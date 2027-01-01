// サーバー通信、ユーザー操作の受付、状態購読
import type { CardData, GameAction, GameView, PlayerId } from "../../server/src/type"
import { master, registerDebugCards, render, setCardDb, showToast, showWaiting, hideWaiting, toggleOrderPick, takeOrderPicks, type UiState } from "./renderer"
import { matchesChoiceFilter } from "./ui/choiceList"
import { handCardEl } from "./ui/hand"
import { effectiveCost } from "../../shared/cost"
import { attachCardArt, preloadCardArt, preserveImages } from "./cardArt"
import { assignPayReserve, initStagedPay, onPaySoulCoreToggle, onPayStageClick, openBravePay, openEffectSummonPay, openEffectSummonScreen, installPayStages, togglePayFieldSoulCore, togglePayReserveSoulCore, updatePayUi } from "./ui/payStages"
import { coreAllocAnswer, stepCoreAlloc } from "./ui/coreAllocSheet"
import { driveCoreSpread, stepSpreadPlan } from "./ui/coreSpreadDock"
import { exReductionEffectiveCount, exReductionPickedIndices, exReductionSymbolsFor, payingCardId, payingIsCostOnly, payingRemaining, payingStageNeeds } from "./ui/paying"
import { extraExcludeCountSum, extraExcludeSatisfies } from "../../shared/rules/summonExtraExclude"
import { setupEffectTooltip } from "./ui/tooltip"
import { battlers, AWAKEN_FROM_RESERVE, canAwakenFromReserve, minLevelCores, payAssistCandidates, imajinDualSwapHosts, canSwapImajinSlot } from "../../shared/rules"
import { trashAccelOptions, trashKourinOptions, trashMagicOptions } from "../../shared/rules/handUsage"
import { magicUseTiming } from "../../shared/magicTiming"
import { braveCombineCandidates, braveExchangeTargets } from "../../shared/summon"
import { DECK_STORAGE_KEY, CUSTOM_DECK_PREFIX, customDecks, deckRecipes, setDeckRecipes, rebuildDeckSelects, rememberDeckSelection, rememberLobbyInputs, loadChangelog } from "./ui/lobby"
import { installOracleMode, resetOracleSync, syncOracleMode } from "./ui/oracleMode"
import { loadPayMode, savePayMode, payModeLabel, payModeHint, submitPaying, changeAltPay, startChoicePaying, assignPayCore } from "./ui/payInput"
import { waitForOpponent, type DeckChoice, type WaitExtra } from "./matchWait"
import { assetUrl } from "./assetUrl"
import { loadLang } from "./lang"
import { registerCardNames, cardName, lang, tr, trMessage } from "../../shared/i18n"
import { installCardDock } from "./ui/cardDock"
import { cancelCardPickSend, driveCardPick, onCardPickClick, rebirthFlashPick } from "./ui/cardPickPanel"
import { installStatusMenu } from "./ui/statusMenu"
import { installSpiritLayout } from "./ui/spiritLayout"
import { buildKourinAction, chooseBraveSummon, confirmExtraCost, executeHandUsageOption, onActivateSetBurstClick, onBurstSetClick, onHandAbilityClick, onHandBurstEffectClick, onHandClick, onMySpiritClick, onOppSpiritClick, onTegamotoClick, onTegamotoFaceDownClick, onTrashAccelClick, onTrashKourinClick, onTrashMagicClick, proceedHandSummon, sendAttack, sendCoreRemove, sendSoulCoreRemove, startMagic, startTrashDeploy, startTrashSummon, tryPlay, tryResolveChoice } from "./ui/play"
import { renderTegamotoPanel } from "./ui/tegamotoPanel"
import { installPcThemeSwitcher } from "./ui/pcThemeSwitcher"
import { installLobbyDeckShowcase, refreshLobbyDeckShowcase, pickRandomAiDeckValue, setShowcaseCards } from "./ui/deckShowcase"
import { installVfxTestPanel } from "./ui/battleVfx"
import { noteOwnCoreAction } from "./ui/vfx/stateChange"
import { createAiPacer } from "./ui/aiPacing"
import { randomId } from "../../shared/randomId"
import { checkRegulation, isNoRegulation, regulationLabel, regulationProblems, type Regulation } from "../../shared/rules/regulation"
import { currentRegulation, installRegulationUi, setBanlistApiData } from "./ui/regulation"
import { hideKourinOriginsModal, tryOpenStateModal } from "./ui/kourinOriginsModal"
import { installSpectate, offerSpectate, sideWord, spectateRow, type SpectateTableRow } from "./ui/spectate"

// socket.io クライアントは /socket.io/socket.io.js から読み込まれる
interface SocketLike {
    readonly connected: boolean
    emit: (event: string, payload?: unknown) => void
    on: (event: string, handler: (payload: any) => void) => void
    off: (event: string, handler?: (payload: any) => void) => void
    connect: () => void
}


// 端末ごとの合言葉。接続が切れても、これが同じなら対戦中の席に戻れる（server/src/roomManager.ts の resume）
function loadPlayerRef(): string {
    try {
        const saved = localStorage.getItem("bs_player_ref")
        if (saved) return saved
        const created = randomId()
        localStorage.setItem("bs_player_ref", created)
        return created
    } catch {
        return randomId() // 保存できない環境では、このページを開いている間だけ有効
    }
}

// 「サーバー上に決着前の対局がある」の目印。ページを読み直したときに席へ戻るかどうかを決める
const IN_MATCH_KEY = "bs_in_match"
function setInMatch(on: boolean): void {
    try {
        if (on) localStorage.setItem(IN_MATCH_KEY, "1")
        else localStorage.removeItem(IN_MATCH_KEY)
    } catch {
        // 保存できなくても、ページを開いている間の再接続は動く（inMatch を見る）
    }
}
let inMatch = (() => {
    try {
        return localStorage.getItem(IN_MATCH_KEY) === "1"
    } catch {
        return false
    }
})()

declare const io: (opts?: { autoConnect?: boolean; auth?: Record<string, string> }) => SocketLike

// ページ読み込み時には接続しない（Cloud Run は min-instances=0 のため、ロビーを開いただけの
// 訪問者にも常時接続させるとコストが伸びる。docs/ops/PERF_PLAN.md §5）。
// 実際に対戦操作をするボタンを押したときだけ connectAndRun() 経由で接続する
const socket = io({ autoConnect: false, auth: { playerRef: loadPlayerRef() } })

// 対戦していない接続はサーバーが15分で切る（課金対策。server/src/index.ts の「放置接続の切断」）。
// サーバーから切られたときだけ socket.io は自動で再接続しないので、次の操作かタブ復帰で繋ぎ直す。
// 切断中の emit は socket.io が溜めて再接続後に送るので、押したボタンはそのまま効く
socket.on("disconnect", (reason: string) => {
    if ((inMatch || view?.spectating) && reason !== "io server disconnect") showToast(tr`接続が切れました。再接続しています…`)
    // 観戦が終わって切られたときは繋ぎ直さない（結果の画面を出したまま、課金の時間を延ばさない）
    if (reason !== "io server disconnect" || view?.spectating) return
    const events = ["pointerdown", "keydown", "visibilitychange"] as const
    const reconnect = () => {
        if (document.visibilityState !== "visible") return
        for (const ev of events) document.removeEventListener(ev, reconnect, true)
        socket.connect()
    }
    for (const ev of events) document.addEventListener(ev, reconnect, true)
})

// 未接続ならボタンを「接続中…」表示にして無効化し、繋がってから action() を実行する。
// Cloud Run が min-instances=0 でコールドスタートする間、ボタンが押せる（＝何も起きていないように
// 見える）のを防ぐ。一定時間で繋がらない場合・接続エラーの場合はボタンを元に戻してトーストで知らせる
const CONNECT_TIMEOUT_MS = 10_000

function connectAndRun(button: HTMLElement, action: () => void): void {
    if (socket.connected) {
        action()
        return
    }
    const btn = button as HTMLButtonElement
    if (btn.disabled) return // 二重クリック防止
    const original = btn.textContent
    btn.disabled = true
    btn.textContent = tr`接続中…`

    const cleanup = () => {
        clearTimeout(timer)
        socket.off("connect", onConnect)
        socket.off("connect_error", onError)
        btn.disabled = false
        btn.textContent = original
    }
    const onConnect = () => {
        cleanup()
        action()
    }
    const onError = () => {
        cleanup()
        showToast(tr`サーバーに接続できませんでした。もう一度お試しください`)
    }
    const timer = setTimeout(onError, CONNECT_TIMEOUT_MS)

    socket.on("connect", onConnect)
    socket.on("connect_error", onError)
    socket.connect()
}


export let view: GameView | null = null
export const ui: UiState = { payMode: loadPayMode(), targeting: null, awakenTarget: null, awakenSoulPick: null, paying: null, directedAttack: null, coAttack: null, blockTarget: null, battleSwapSummon: null, braveSummonSelect: null, altSummonSelect: null, combineBrave: null, kourinSelect: null, exReductionSelect: null, soulCoreOnlySelect: null, extraDiscardPick: null, magicConfirm: null, magicTiming: null, soulSwapSelect: null, stepper: null, choiceMoreKey: null, choiceMoreOpen: false, choiceFilter: "", coreAlloc: null, coreAllocOpen: false, coreSpreadPlan: null, coreSpreadAuto: false, coreSpreadOpen: false, burstResetConfirm: null, rebirthConfirm: null, abilitySelect: null }
type TrashTab = "mine" | "opp" | "myExcluded" | "oppExcluded"
let activeTrashTab: TrashTab = "mine"
let activeTegamotoTab: "mine" | "opp" = "mine"
let lastErrorText: string = ""
// joined の種別を区別する（"room" = 合言葉ルーム、"random" / "ai" = 即対戦）
let joinMode: "room" | "random" | "ai" = "room"

// AI戦はブラウザの中の Worker（public/src/aiWorker/worker.ts）が相手をする。サーバーへは接続しない
// （接続を張っている間ずっと Cloud Run の課金が続くため。docs/ops/DEPLOY_CLOUDRUN.md §5）
let aiWorker: Worker | null = null
// 対戦の進行を受けるハンドラ。サーバー（socket）と Worker が同じイベント名で送ってくる
const gameHandlers: Record<string, (payload: any) => void> = {}
const aiPacer = createAiPacer((v) => gameHandlers["state"]?.(v))

// AI 戦（Worker / サーバーフォールバック共通）だけペーシングを通し、対人戦は素通しにする
function applyState(v: GameView): void {
    if (joinMode === "ai") return aiPacer.push(v)
    gameHandlers["state"]?.(v)
}

function onGame(event: string, handler: (payload: any) => void): void {
    gameHandlers[event] = handler
    if (event === "state") {
        socket.on("state", (v: GameView) => applyState(v))
    } else {
        socket.on(event, handler)
    }
}

type AiCrash = { message: string; stack: string; turn?: number; phase?: string; logTail: string[] }
// Worker の中で起きた例外と AI の手詰まりを、利用者の操作なしでバグ報告として送る（サーバーは AI戦の中身を見ていないので、送らないと誰にも届かない）。
// 同じ対戦で例外が続いても送るのは1回（サーバーの受け口は1分5件までで、手動の報告の枠を潰さないため）
let aiCrashReported = false
function reportAiCrash(crash: AiCrash): void {
    if (aiCrashReported) return
    aiCrashReported = true
    const detail = [crash.stack || crash.message, "", "--- 直前のログ ---", ...crash.logTail].join("\n")
    fetch("/api/bug-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            category: "対戦（ルール・効果）",
            summary: `AI戦の異常（自動送信）: ${crash.message}`.slice(0, 100),
            // 受け口の上限は4000文字。例外の内容を先頭に置き、あふれるのはログの古い側ではなく末尾になるが、原因の行は残る
            detail: detail.slice(0, 4000),
            clientContext: { phase: crash.phase, turn: crash.turn, uiMode: "ai-local", lastError: crash.message },
        }),
    }).catch(() => {})
}

// Worker を起動して AI戦を始める。起動できないブラウザでは、従来どおりサーバーの AI と対戦する
function startLocalAi(button: HTMLElement, payload: unknown): void {
    const btn = button as HTMLButtonElement
    if (btn.disabled) return
    const original = btn.textContent
    btn.disabled = true
    btn.textContent = tr`準備中…`
    const restore = () => {
        btn.disabled = false
        btn.textContent = original
    }
    let worker: Worker
    const fallback = () => {
        if (view) return showToast(tr`AI戦でエラーが起きました。ロビーに戻ってやり直してください`)
        worker?.terminate()
        aiWorker = null
        aiPacer.reset()
        restore()
        connectAndRun(btn, () => socket.emit("startAi", payload))
    }
    try {
        // Worker もカードデータを取るので、版つきの URL を渡す（本体と同じ URL ならブラウザのキャッシュから読める）
        const workerUrl = new URL(assetUrl("/dist/aiWorker.js"), location.href)
        workerUrl.searchParams.set("cards", assetUrl("/api/cards"))
        workerUrl.searchParams.set("banlist", assetUrl("/api/banlist"))
        worker = new Worker(workerUrl)
    } catch {
        return fallback()
    }
    aiPacer.reset()

    worker.onerror = fallback
    worker.onmessage = (e: MessageEvent<{ event: string; payload?: unknown }>) => {
        if (e.data.event === "crash") return reportAiCrash(e.data.payload as AiCrash)
        if (e.data.event !== "state") {
            restore() // joined か、デッキ不正などの errorMessage
            if (e.data.event === "errorMessage") aiPacer.clearOwnAction()
            gameHandlers[e.data.event]?.(e.data.payload)
            return
        }
        applyState(e.data.payload as GameView)
    }
    aiWorker = worker
    aiCrashReported = false
    worker.postMessage({ event: "startAi", payload })
    // 対戦開始の件数の記録（失敗しても対戦には関係ない）
    fetch("/api/ai-start", { method: "POST" }).catch(() => {})
}

export function send(action: GameAction): void {
    if (view?.spectating) return
    if (!confirmExtraCost(action)) return
    if (joinMode === "ai" && aiPacer.pending()) {
        // 古い盤面で選んだ操作は送らない。最新の盤面を出して、選び直してもらう
        aiPacer.flush()
        showToast(tr`相手の処理の表示を最後まで進めました。もう一度操作してください`)
        return
    }
    if (joinMode === "ai") aiPacer.markOwnAction()
    noteOwnCoreAction(action)
    emitAction(action)
}

function emitAction(action: GameAction): void {
    if (aiWorker) aiWorker.postMessage({ event: "action", payload: action })
    else socket.emit("action", action)
}

// トラッシュ／除外ゾーン（excludedCards。公開ゾーンなので相手分も出す。#1717）の一覧
function renderTrashPanel(view: GameView, tab: TrashTab): void {
    const trashContent = document.getElementById("trash-content")
    if (!trashContent) return
    const nextTrash = document.createElement("div")

    const excluded = tab === "myExcluded" || tab === "oppExcluded"
    const pid = tab === "mine" || tab === "myExcluded" ? view.you : opponentOf(view.you)
    const trash = (excluded ? view.players[pid].excludedCards : view.players[pid].trashCards) || []
    // タブに枚数を出す（除外があることに気づけるように）
    const tabLabels: [string, string, number][] = [
        ["tab-my-trash", sideWord(true, tr`自分`), view.players[view.you].trashCards.length],
        ["tab-opp-trash", sideWord(false, ""), view.players[opponentOf(view.you)].trashCards.length],
        ["tab-my-excluded", tr`${sideWord(true, tr`自分`)}の除外`, view.players[view.you].excludedCards.length],
        ["tab-opp-excluded", tr`${sideWord(false, "")}の除外`, view.players[opponentOf(view.you)].excludedCards.length],
    ]
    for (const [id, label, n] of tabLabels) {
        const btn = document.getElementById(id)
        if (btn) btn.textContent = `${label}(${n})`
    }
    if (trash.length === 0) {
        const empty = document.createElement("div")
        empty.className = "trash-empty"
        empty.textContent = excluded ? tr`除外されたカードはありません` : tr`トラッシュにカードはありません`
        nextTrash.appendChild(empty)
    }
    const summonableSet = tab === "mine" && view.trashSummonable ? new Set(view.trashSummonable) : null
    const deployableSet = tab === "mine" && view.trashDeployable ? new Set(view.trashDeployable) : null
    const firstSummonableIndex = new Map<string, number>()
    const firstDeployableIndex = new Map<string, number>()
    const firstAccelUsable = new Map<string, { idx: number; effectId: string; label: string }>()
    const firstKourinUsable = new Map<string, { idx: number; label: string }>()
    const firstMagicUsable = new Map<string, { idx: number; label: string }>()
    
    const groupedTrash = new Map<string, number>()
    trash.forEach((cardId, idx) => {
        groupedTrash.set(cardId, (groupedTrash.get(cardId) || 0) + 1)
        if (summonableSet?.has(idx) && !firstSummonableIndex.has(cardId)) firstSummonableIndex.set(cardId, idx)
        if (deployableSet?.has(idx) && !firstDeployableIndex.has(cardId)) firstDeployableIndex.set(cardId, idx)
        if (tab === "mine" && !view.spectating) {
            const aOpt = !firstAccelUsable.has(cardId) ? trashAccelOptions(view, view.you, idx).find((o) => o.usable || o.usableField) : undefined
            if (aOpt) firstAccelUsable.set(cardId, { idx, effectId: aOpt.effectId, label: aOpt.label })
            const kOpt = !firstKourinUsable.has(cardId) ? trashKourinOptions(view, view.you, idx).find((o) => o.usable) : undefined
            if (kOpt) firstKourinUsable.set(cardId, { idx, label: kOpt.label })
            const mOpt = !firstMagicUsable.has(cardId) ? trashMagicOptions(view, view.you, idx).find((o) => o.usable || o.usableField) : undefined
            if (mOpt) firstMagicUsable.set(cardId, { idx, label: mOpt.label })
        }
    })
    
    groupedTrash.forEach((count, cardId) => {
        const m = master(cardId)
        const item = document.createElement("div")
        item.className = "trash-card-item"
        const el = document.createElement("div")
        el.className = "card"
        const summonIdx = firstSummonableIndex.get(cardId)
        const deployIdx = firstDeployableIndex.get(cardId)
        const accelOpt = firstAccelUsable.get(cardId)
        const kourinOpt = firstKourinUsable.get(cardId)
        const magicOpt = firstMagicUsable.get(cardId)
        if (summonIdx !== undefined || deployIdx !== undefined || accelOpt !== undefined || kourinOpt !== undefined || magicOpt !== undefined) el.classList.add("usable")
        el.style.setProperty("--c-main", `var(--c-${m.colors[0]})`)
        el.style.setProperty("--c-sub", `var(--c-${m.colors[m.colors.length > 1 ? 1 : 0]})`)
        const name = document.createElement("div")
        name.className = "name"
        name.textContent = cardName(m)
        name.style.fontSize = "10px"
        name.style.whiteSpace = "nowrap"
        name.style.overflow = "hidden"
        name.style.textOverflow = "ellipsis"
        el.appendChild(name)
        
        if (count > 1) {
            const badge = document.createElement("div")
            badge.className = "count-badge"
            badge.textContent = `x${count}`
            el.appendChild(badge)
        }
        
        attachCardArt(el, cardId, cardName(m))
        el.dataset.cardId = cardId // enable tooltip
        item.appendChild(el)
        const addBtn = (label: string, attrs: Record<string, string>) => {
            const btn = Object.assign(document.createElement("button"), { type: "button", className: "trash-summon-btn", textContent: label })
            Object.assign(btn.dataset, attrs)
            item.appendChild(btn)
        }
        if (summonIdx !== undefined) addBtn(tr`召喚`, { trashSummon: String(summonIdx) })
        if (deployIdx !== undefined) addBtn(tr`配置`, { trashDeploy: String(deployIdx) })
        if (accelOpt !== undefined) addBtn(accelOpt.label, { trashAccel: String(accelOpt.idx), trashAccelEffectId: accelOpt.effectId })
        if (kourinOpt !== undefined) addBtn(kourinOpt.label, { trashKourin: String(kourinOpt.idx) })
        if (magicOpt !== undefined) addBtn(magicOpt.label, { trashMagic: String(magicOpt.idx) })
        nextTrash.appendChild(item)
    })
    preserveImages(trashContent, nextTrash)
    trashContent.replaceChildren(...nextTrash.childNodes)
}

export function rerender(): void {
    if (view) {
        render(view, ui)
        renderTrashPanel(view, activeTrashTab)
        renderTegamotoPanel(view, ui, activeTegamotoTab)
    }
}

// ---- サーバーからのイベント ----

onGame("joined", () => {
    resetOracleSync()
    if (joinMode === "room") {
        showWaiting()
    }
})

socket.on("joinCancelled", () => {
    hideWaiting()
    // 相手が現れなかったルームから席を外した直後なら、同じ条件で待ち直す
    if (arrival?.expired) {
        const { retry } = arrival
        arrival = null
        showToast(tr`相手が来なかったので、待ち直します`)
        retry()
    }
})

// ---- 相手待ち（ランダムマッチ・合言葉ルーム） ----
// 待っている間は接続を張らず、数秒おきに問い合わせる（public/src/matchWait.ts）。相手が決まってから socket をつないでルームへ入る

// 待ちをやめる関数。待っていなければ null
let stopWaiting: (() => void) | null = null
// 相手が決まって入ったルームで、相手の到着を待っている間の控え。
// 相手が roomId を受け取る前にタブを閉じていると自分だけがルームに残るので、来なければ席を外して待ち直す
let arrival: { timer: ReturnType<typeof setTimeout>; join: () => void; retry: () => void; expired: boolean } | null = null
const ARRIVAL_TIMEOUT_MS = 15_000

// waiting が null なら待っていない表示に戻す
function showRandomWait(waiting: number | null): void {
    byId("random-match-btn").classList.toggle("hidden", waiting !== null)
    byId("random-match-status").classList.toggle("hidden", waiting === null)
    if (waiting !== null) byId("random-match-waiting").textContent = tr`相手を探しています（${waiting}人待ち）`
}
// 自分が作って待っている公開ルームの pool（一覧で自分の部屋に［入る］を出さないため）
let myPubPool: string | null = null
function showPubWait(waiting: number | null): void {
    byId("pub-room-btn").classList.toggle("hidden", waiting !== null)
    byId("pub-room-status").classList.toggle("hidden", waiting === null)
    if (waiting === null) myPubPool = null
}
function showRoomWait(waiting: number | null): void {
    if (waiting === null) hideWaiting()
    else showWaiting()
}

// 待ちをやめる。相手が決まってルームで到着を待っている最中なら、席も外す
function cancelWaiting(): void {
    if (arrival) {
        clearTimeout(arrival.timer)
        const { join } = arrival
        arrival = null
        join()
    }
    stopWaiting?.()
    stopWaiting = null
    showRandomWait(null)
    showPubWait(null)
    hideWaiting()
    offerSpectate(null)
    void refreshLobby()
}

// デッキの選択肢の値（構築済みのレシピ名か、カスタムデッキの印つきの名前）から、カード枚数マップを返す
function deckCardsOf(value: string): Record<string, number> | null {
    if (value.startsWith(CUSTOM_DECK_PREFIX)) return customDecks.get(value.slice(CUSTOM_DECK_PREFIX.length)) ?? null
    return deckRecipes[value]?.cards ?? null
}

// デッキの選択肢の値から、入っているカードの cardId
function deckCardIdsOf(value: string): string[] {
    return Object.keys(deckCardsOf(value) ?? {})
}

// 選んだ時代で自分のデッキが通るか（判定は shared の checkRegulation を呼ぶだけ。#1292）
function checkMyDeckRegulation(): string | null {
    const reg = currentRegulation()
    if (isNoRegulation(reg)) return null
    const cards = deckCardsOf((byId("deck-select") as HTMLSelectElement).value)
    if (!cards) return null
    return checkRegulation(cards, reg)
}

function selectedDeck(): DeckChoice | null {
    const deck = (byId("deck-select") as HTMLSelectElement).value
    if (!deck.startsWith(CUSTOM_DECK_PREFIX)) return { deck }
    // カスタムデッキ: カードリスト（cardId -> 枚数）を付けて送信する
    const deckName = deck.slice(CUSTOM_DECK_PREFIX.length)
    const deckCards = customDecks.get(deckName)
    if (!deckCards) {
        showToast(tr`カスタムデッキが見つかりません: ${deckName}`)
        return null
    }
    return { deckCards }
}

function startWaiting(mode: "room" | "random", pool: string, button: HTMLElement, showWait: (waiting: number | null) => void, extra: WaitExtra = {}): boolean {
    const name = (byId("name-input") as HTMLInputElement).value.trim() || "プレイヤー"
    const deck = selectedDeck()
    if (!deck) return false
    // ランダムマッチは対戦の条件を使わない
    const usesConditions = !extra.joinOnly && pool !== "random"
    if (usesConditions) {
        const regErr = checkMyDeckRegulation()
        if (regErr) {
            showToast(trMessage(regErr))
            return false
        }
    }
    preloadCardArt(deckCardIdsOf((byId("deck-select") as HTMLSelectElement).value))
    cancelWaiting()
    joinMode = mode
    showWait(1)
    let listed = false
    // 公開ルームへ入るだけの人は禁止・制限を選んでいないので送らない（部屋の選択に従う）
    const waitExtra: WaitExtra = usesConditions ? { ...extra, regulation: currentRegulation() } : extra
    stopWaiting = waitForOpponent(pool, deck, {
        // 並んだ直後に一覧を取り直す（自分の公開ルームが出た・ランダムの人数が増えたのをすぐ見せる）
        onWaiting: (waiting) => {
            if (!listed) {
                listed = true
                void refreshLobby()
            }
            showWait(waiting)
        },
        onFailed: (message) => {
            stopWaiting = null
            showWait(null)
            offerSpectate(null)
            showToast(message)
        },
        onSpectatable: mode === "room" ? offerSpectate : () => {},
        onGone: () => {
            stopWaiting = null
            showWait(null)
            showToast(tr`その部屋はもう埋まりました`)
            void refreshLobby()
        },
        onMatched: (roomId) => {
            stopWaiting = null
            showWait(null)
            offerSpectate(null)
            showToast(tr`対戦相手が見つかりました`)
            // 盤面を作るデバッグの入口（/api/debug/setup）が要る実際のルームID。入力したルーム名は待ち合わせの名前で、IDとは別（docs/guide/DEBUG_SETUPS.md）
            ;(window as unknown as { ROOM?: string }).ROOM = roomId
            // 同じ内容の join をもう一度送ると、サーバーは参加の取り消しとして扱う
            // 部屋の条件はサーバーが待ち合わせのときのものを使うので送らない
            const join = () => socket.emit("join", { roomId, name, ...deck })
            const retry = () => startWaiting(mode, pool, button, showWait, extra)
            const timer = setTimeout(() => {
                if (!arrival) return
                if (!socket.connected) {
                    arrival = null
                    return retry()
                }
                arrival.expired = true
                join()
            }, ARRIVAL_TIMEOUT_MS)
            arrival = { timer, join, retry, expired: false }
            connectAndRun(button, join)
        },
    }, waitExtra)
    return true
}

// ---- いまのロビー（待ち人数・対戦中の卓・公開ルームの一覧）。socket は使わず3秒おきに取る ----
// 待ちの問い合わせ（matchWait.ts）と同じ間隔。閉じた部屋が一覧に残って見える時間をこれ以下にするため
const LOBBY_POLL_MS = 3_000
type LobbyInfo = {
    random: number
    playing: number
    online?: number
    // 部屋の対戦条件も載る（表示は後で。#1483）
    rooms: { pool: string; name: string; since: number; regulation: Regulation; regulationLabel: string }[]
    tables: SpectateTableRow[]
}
let lobbyInfo: LobbyInfo | null = null
let lobbyTimer: ReturnType<typeof setInterval> | undefined

function renderLobby(): void {
    if (!lobbyInfo) return
    byId("lobby-counts").textContent = tr`ランダムマッチ待ち ${lobbyInfo.random}人・対戦中 ${lobbyInfo.playing}卓`
    const ul = byId("lobby-rooms")
    ul.replaceChildren()
    if (lobbyInfo.rooms.length + lobbyInfo.tables.length === 0) {
        const li = document.createElement("li")
        li.textContent = tr`公開ルームはありません`
        ul.append(li)
    }
    const myDeckSelect = document.getElementById("deck-select") as HTMLSelectElement | null
    const myCards = myDeckSelect ? deckCardsOf(myDeckSelect.value) : null
    for (const r of lobbyInfo.rooms) {
        const li = document.createElement("li")
        const info = document.createElement("div")
        info.className = "lobby-room-info"

        const name = document.createElement("span")
        name.className = "lobby-room-name"
        // 名前は利用者の入力なので textContent で入れる
        name.textContent = tr`${r.name}（待ち ${Math.max(0, Math.floor((Date.now() - r.since) / 60_000))}分）`
        info.append(name)

        const cond = document.createElement("span")
        cond.className = "lobby-room-cond"
        cond.textContent = trMessage(r.regulationLabel || (r.regulation ? regulationLabel(r.regulation) : "制限なし"))
        info.append(cond)

        // 自分のデッキが判定できるときだけ条件を通るか確かめ、通らない部屋は薄く出して1件目の理由を添える
        const firstProblem = myCards && r.regulation ? (regulationProblems(myCards, r.regulation)[0] ?? null) : null
        if (firstProblem) {
            li.classList.add("lobby-room-blocked")
            const reason = document.createElement("span")
            reason.className = "lobby-room-reason"
            reason.textContent = trMessage(firstProblem)
            info.append(reason)
        }

        li.append(info)
        if (r.pool !== myPubPool) {
            const btn = document.createElement("button")
            btn.textContent = tr`入る`
            btn.addEventListener("click", () => startWaiting("random", r.pool, btn, showPubWait, { joinOnly: true }))
            li.append(btn)
        }
        ul.append(li)
    }
    ul.append(...lobbyInfo.tables.map(spectateRow))
}

function renderOnlineCount(online: unknown): void {
    const el = document.getElementById("online-count")
    if (!el) return
    if (typeof online === "number") {
        el.textContent = tr`オンライン ${online}`
        el.classList.remove("hidden")
    } else {
        el.classList.add("hidden")
    }
}

async function refreshLobby(): Promise<void> {
    try {
        const res = await fetch(`/api/lobby?ref=${encodeURIComponent(loadPlayerRef())}`)
        if (!res.ok) throw new Error("not ok")
        lobbyInfo = (await res.json()) as LobbyInfo
        renderLobby()
        renderOnlineCount(lobbyInfo.online)
    } catch {
        // 取れなかったときはオンライン数を出さない（ロビー一覧の表示は前の値のまま次の回に任せる）
        renderOnlineCount(undefined)
    }
}

function syncLobbyPolling(): void {
    const active = document.visibilityState === "visible" && !byId("lobby").classList.contains("hidden")
    if (active && lobbyTimer === undefined) {
        void refreshLobby()
        lobbyTimer = setInterval(() => {
            if (byId("lobby").classList.contains("hidden")) return syncLobbyPolling()
            void refreshLobby()
        }, LOBBY_POLL_MS)
    } else if (!active && lobbyTimer !== undefined) {
        clearInterval(lobbyTimer)
        lobbyTimer = undefined
    }
}

onGame("state", (v: GameView) => {
    view = v
    syncOracleMode(v, byId("btn-oracle-mode"))
    ui.targeting = null // 状態が変わったら対象選択はリセット
    ui.awakenTarget = null // 覚醒モードもリセット（続けて移す場合は再度バッジをクリック）
    ui.awakenSoulPick = null
    ui.paying = null // 支払いモードもリセット
    ui.directedAttack = null // 指定アタックの対象選択モードもリセット
    ui.coAttack = null
    ui.blockTarget = null
    ui.exReductionSelect = null // 《継召》の除外カード選択もリセット
    ui.soulCoreOnlySelect = null // 《ソウルマジック》の選択もリセット
    ui.extraDiscardPick = null
    ui.magicConfirm = null
    ui.rebirthConfirm = null
    ui.magicTiming = null
    ui.abilitySelect = null // 起動能力の選択もリセット
    ui.soulSwapSelect = null // [ソウルコア]の交換モードもリセット
    ui.braveSummonSelect = null // ブレイヴの召喚方法選択もリセット
    ui.altSummonSelect = null // 代替召喚の方法選択もリセット
    ui.battleSwapSummon = null // 入れ替え召喚の対象選択もリセット
    ui.combineBrave = null // 合体・交換の対象選択もリセット
    ui.kourinSelect = null // 《煌臨》の対象選択もリセット
    hideKourinOriginsModal()
    if (v.spectating) return rerender()
    // 効果による召喚・配置は、置く数の選択も含めて手札からの召喚と同じ2段の支払い画面で開く
    openEffectSummonScreen(v)
    driveCardPick(v, send)
    rerender()
    // 支払い「自動」なら、効果のコストを[ソウルコア]以外のリザーブだけで払えるときは聞かずに払う（「手動」なら毎回支払い元を選ぶ）
    const costPay = v.pendingChoice?.pid === v.you ? v.pendingChoice.effectCostPay : undefined
    const me = v.players[v.you]
    // 置くコアの数（Lv）を選ぶ待ち（keepByOption）は選ぶのが目的なので、2つ以上あれば自動では送らない
    const pcOptions = v.pendingChoice?.options ?? []
    const choosingLv = costPay?.keepByOption !== undefined && pcOptions.length >= 2
    if (costPay && !costPay.requireSoulCore && !choosingLv && ui.payMode === "auto" && me.reserve - (me.soulCore?.zone === "reserve" ? 1 : 0) >= costPay.need + (costPay.keep ?? 0)) {
        send({ type: "resolveChoice", option: costPay.keepByOption !== undefined ? pcOptions[0] ?? "支払う" : "支払う" })
    } else if (costPay && costPay.keepByOption === undefined && pcOptions.length === 1 && pcOptions[0] === "支払う") {
        // 選択肢が「支払う」1つだけなら押す意味が無いので、コアを選ぶ支払いの画面を直接開く（2026-12-11 ユーザー指摘「支払う、いらなくね」）
        if (costPay.reserveOnly) send({ type: "resolveChoice", option: "支払う" })
        else {
            ui.paying = { handIndex: -1, forMeisai: { option: "支払う", cardId: costPay.sourceCardId, need: costPay.need + (costPay.keep ?? 0), effectCost: true }, assigned: {}, discardHandIndices: [], millPay: 0, shinsokuAssistInstanceIds: [] }
            initStagedPay(v, ui.paying)
            rerender()
        }
    }
    // コア取り除き spread のドック：選択が終わっていたら予定を捨て、自動送信中なら次の1個を送る（#927）
    driveCoreSpread(v, ui, send)
})

onGame("errorMessage", (message: string) => {
    if (joinMode === "ai") aiPacer.clearOwnAction()
    lastErrorText = message
    cancelCardPickSend()
    ui.coreSpreadAuto = false // spread の自動送信がエラーで止まったら、ドックを操作できる状態に戻す（#927）
    ui.magicTiming = null
    // 送信時に ui.magicConfirm や ui.paying を消して state 待ちにした操作がエラーで却下されたとき、
    // 画面に残った確認欄・支払いシートを消して元の操作状態へ戻す
    if (view) rerender()
    showToast(message)
})

// 運営からのお知らせ（null で消える）
socket.on("notice", (message: string | null) => {
    const el = document.getElementById("notice-banner")
    if (!el) return
    el.textContent = message ?? ""
    el.classList.toggle("hidden", message === null)
})

socket.on("opponentLeft", () => {
    showToast(tr`相手の接続が切れました（しばらくは相手が戻れます）`)
})

socket.on("opponentBack", () => {
    showToast(tr`相手が戻りました`)
})

// ---- 席に戻る ----
// サーバー上の対局（socket 経由の state）が決着前のあいだだけ目印を立て、繋がるたびに席へ戻してもらう
socket.on("debugCards", (cards: CardData[]) => {
    registerDebugCards(cards)
})
socket.on("state", (v: GameView) => {
    if (v.spectating) return
    if (arrival) clearTimeout(arrival.timer)
    arrival = null
    inMatch = !v.winner
    setInMatch(inMatch)
})
socket.on("connect", () => {
    resetOracleSync()
    if (inMatch) socket.emit("resume")
})
socket.on("resumeFailed", () => {
    const wasPlaying = view !== null
    inMatch = false
    setInMatch(false)
    if (wasPlaying) showToast(tr`対戦が終了していたため、戻れませんでした`)
})

// 入ろうとした合言葉の部屋がもう2人で対戦中だった
socket.on("roomFull", ({ roomId }: { roomId: string }) => {
    if (arrival) clearTimeout(arrival.timer)
    arrival = null
    hideWaiting()
    offerSpectate(roomId)
})

// ---- 手札クリック ----

// ---- フィールドクリック ----

export function opponentOf(pid: PlayerId): PlayerId {
    return pid === "p1" ? "p2" : "p1"
}

// ---- カスタムデッキ（デッキビルダーの localStorage 保存分） ----


window.addEventListener("storage", (e) => {
    if (e.key === DECK_STORAGE_KEY || e.key === "bsweb:deckCovers") {
        rebuildDeckSelects()
        refreshLobbyDeckShowcase()
    }
})

// ---- DOM イベント登録 ----

export function byId(id: string): HTMLElement {
    const el = document.getElementById(id)
    if (!el) throw new Error(`要素が見つかりません: #${id}`)
    return el
}

// 場のカードの操作ボタン（コアの −／＋・覚醒・合体・分離・交換・起動・[ソウルコア]の交換と支払い）を押したときの処理。押したのがボタンでなければ false。
// スマホでは同じボタンを場のカードでなく下の欄（ui/cardDock.ts）に出すので、場とネクサスの欄と下の欄の3か所から呼ぶ
function cardButtonAction(t: HTMLElement): boolean {
    // 【烈神速】の配分：カードの上の −／＋（PC。ui/coreAllocSheet.ts）
    const allocBtn = t.closest<HTMLElement>("[data-alloc]")
    if (allocBtn && view?.pendingChoice?.distributeCores) {
        ui.coreAlloc = stepCoreAlloc(view.pendingChoice, ui.coreAlloc ?? {}, String(allocBtn.dataset.alloc), Number(allocBtn.dataset.delta))
        rerender()
        return true
    }
    // [ソウルコア]の1:1交換バッジ（§1.4）が先（カードクリックと区別する）
    const soulSwapBtn = t.closest<HTMLElement>("[data-soulswap]")
    if (soulSwapBtn) {
        ui.soulSwapSelect = { fromInstanceId: String(soulSwapBtn.dataset.soulswap) }
        ui.targeting = null
        ui.paying = null
        rerender()
        return true
    }
    // 覚醒バッジが先（カードクリックと区別する）
    const awakenBtn = t.closest<HTMLElement>("[data-awaken]")
    if (awakenBtn) {
        ui.awakenTarget = String(awakenBtn.dataset.awaken)
        ui.awakenSoulPick = null
        ui.targeting = null // 覚醒モード開始時はマジックの対象選択を解除
        ui.paying = null
        rerender()
        return true
    }
    // 合体バッジ（BRAVE.md §6.4）：クリックで合体先の選択モードへ入る
    const combineBtn = t.closest<HTMLElement>("[data-combine]")
    if (combineBtn) {
        if (!view) return true
        const braveInstanceId = String(combineBtn.dataset.combine)
        // スピリット状態のブレイヴと、1体と合体中の異魔神ブレイヴ（2体目合体。#1714）の両方を引く
        const brave =
            battlers(view.players[view.you]).find((sp) => sp.instanceId === braveInstanceId) ??
            view.players[view.you].field.combinedBraves.find((sp) => sp.instanceId === braveInstanceId)
        if (brave) {
            ui.combineBrave = {
                braveInstanceId,
                candidateIds: braveCombineCandidates(view, view.you, brave.cardId, { braveInstanceId }),
            }
            ui.targeting = null
            ui.awakenTarget = null
            ui.paying = null
            rerender()
        }
        return true
    }
    // 異魔神の左右合体で各ホストから「交換」を押したとき：交換先の選択モードへ（外す側を持っていく）
    const exchangeSideBtn = t.closest<HTMLElement>("[data-exchange-side]")
    if (exchangeSideBtn) {
        if (!view) return true
        const braveInstanceId = String(exchangeSideBtn.dataset.exchangeSide)
        const fromHostInstanceId = String(exchangeSideBtn.dataset.exchangeFromHost)
        // 交換先には反対側のホストも含める（選ぶと左右が入れ替わる）
        const dual = imajinDualSwapHosts(view, view.you, braveInstanceId)
        const partnerId = dual === null ? null : (dual.left.instanceId === fromHostInstanceId ? dual.right.instanceId : dual.left.instanceId)
        const candidateIds = braveExchangeTargets(view, view.you, braveInstanceId, fromHostInstanceId)
        if (partnerId !== null && !candidateIds.includes(partnerId)) candidateIds.push(partnerId)
        ui.combineBrave = { braveInstanceId, candidateIds, exchange: true, fromHostInstanceId }
        ui.targeting = null
        ui.awakenTarget = null
        ui.paying = null
        rerender()
        return true
    }
    // 交換バッジ（§6.4.1）：合体先の選択モードを交換として使う。
    // 片方だけ合体中の異魔神で左右入れ替えできるなら、合体中のスピリット自身も候補に含める（2026-12-22 利用者決定）
    const exchangeBtn = t.closest<HTMLElement>("[data-exchange]")
    if (exchangeBtn) {
        if (!view) return true
        const braveInstanceId = String(exchangeBtn.dataset.exchange)
        const candidateIds = braveExchangeTargets(view, view.you, braveInstanceId)
        let selfSwapHostId: string | undefined
        if (canSwapImajinSlot(view, view.you, braveInstanceId)) {
            const host = battlers(view.players[view.you]).find((sp) => (sp.braveRefs ?? []).some((r) => r.instanceId === braveInstanceId))
            if (host) {
                selfSwapHostId = host.instanceId
                if (!candidateIds.includes(host.instanceId)) candidateIds.push(host.instanceId)
            }
        }
        ui.combineBrave = {
            braveInstanceId,
            candidateIds,
            exchange: true,
            ...(selfSwapHostId !== undefined ? { selfSwapHostId } : {}),
        }
        ui.targeting = null
        ui.awakenTarget = null
        ui.paying = null
        rerender()
        return true
    }
    // 分離バッジ（§6.4）：リザーブで払えるならそのまま送り、足りなければ支払いモードへ入る
    const detachBtn = t.closest<HTMLElement>("[data-detach]")
    if (detachBtn) {
        if (!view) return true
        const braveInstanceId = String(detachBtn.dataset.detach)
        const brave = view.players[view.you].field.combinedBraves.find((b) => b.instanceId === braveInstanceId)
        if (!brave) return true
        // 異魔神の片方だけ分離（#1736）は合体継続で置くコアが要らないので、そのまま送る
        const hostInstanceId = detachBtn.dataset.detachHost
        if (hostInstanceId !== undefined) {
            send({ type: "detachBrave", braveInstanceId, hostInstanceId })
            return true
        }
        const need = minLevelCores(master(brave.cardId))
        if (ui.payMode === "auto" && view.players[view.you].reserve - (view.players[view.you].soulCore?.zone === "reserve" ? 1 : 0) >= need) {
            send({ type: "detachBrave", braveInstanceId })
        } else {
            openBravePay(view, { forDetachBraveInstanceId: braveInstanceId })
            rerender()
        }
        return true
    }
    if (onActivateSetBurstClick(t)) return true // セット中バーストのフラッシュ発動（flashActivate。G51-4）
    // フラッシュタイミングの《転醒》ボタン（起動能力と同じ見た目・同じ場所）
    const rebirthFlashBtn = t.closest<HTMLElement>("[data-rebirth-flash]")
    if (rebirthFlashBtn) {
        // すぐには使わず、転醒前と転醒後の効果を見て決める欄を開く（2027-01-01 ユーザー指摘）
        ui.rebirthConfirm = String(rebirthFlashBtn.dataset.rebirthFlash)
        rerender()
        return true
    }
    // 起動能力バッジ（覚醒と同様、カードクリックより先に判定）
    const activateBtn = t.closest<HTMLElement>("[data-activate]")
    if (activateBtn) {
        send({
            type: "activateAbility",
            instanceId: String(activateBtn.dataset.activate),
            effectId: String(activateBtn.dataset.effect),
        })
        return true
    }
    // 起動能力が複数ある合体スピリットのバッジ：まず使う効果を選ばせる（#772）
    const activateChoiceBtn = t.closest<HTMLElement>("[data-activate-choice]")
    if (activateChoiceBtn) {
        ui.abilitySelect = { hostInstanceId: String(activateChoiceBtn.dataset.activateChoice) }
        rerender()
        return true
    }
    // コア移動ボタンが先（カードクリックと区別する）
    const coreBtn = t.closest<HTMLElement>("[data-core]")
    if (coreBtn) {
        const direction = String(coreBtn.dataset.core)
        const instanceId = String(coreBtn.dataset.instanceId)
        if (direction === "add-soul") {
            send({ type: "moveCore", instanceId, direction: "add", soulCore: true })
        } else if (direction === "remove-soul") {
            sendSoulCoreRemove(instanceId)
        } else if (direction === "add") {
            send({ type: "moveCore", instanceId, direction })
        } else if (direction === "remove") {
            sendCoreRemove(instanceId)
        } else if (direction.startsWith("set-")) {
            const targetCores = parseInt(direction.split("-")[1] || "0", 10)
            const currentCores = parseInt(coreBtn.dataset.currentCores || "0", 10)
            if (targetCores > currentCores) {
                // 案B-inside: 不足ぶんは通常コアで置き、足りなければリザーブの[ソウルコア]を1個引く（2026-10-06）
                const soulInReserve = view?.players[view.you].soulCore?.zone === "reserve"
                const normalReserve = (view?.players[view.you].reserve ?? 0) - (soulInReserve ? 1 : 0)
                const need = targetCores - currentCores
                const normalAdds = Math.min(need, normalReserve)
                for (let i = 0; i < normalAdds; i++) {
                    send({ type: "moveCore", instanceId, direction: "add" })
                }
                if (need - normalAdds === 1 && soulInReserve) {
                    send({ type: "moveCore", instanceId, direction: "add", soulCore: true })
                }
            } else if (currentCores > targetCores) {
                for (let i = 0; i < currentCores - targetCores; i++) {
                    send({ type: "moveCore", instanceId, direction: "remove" })
                }
            }
        }
        return true
    }
    // 支払いモード中: リザーブ上のソウルコア別札をクリックで使う／使わない切り替え（§8.4）
    const soulReserveBtn = t.closest<HTMLElement>("[data-soul-reserve]")
    if (soulReserveBtn) {
        if (!ui.paying || !view) return true
        togglePayReserveSoulCore()
        return true
    }
    // 支払いモード中: 対象カードの[ソウルコア]の使い方を選ぶボタン（2026-10-06）。
    // 2段支払いシート中（§8.4）は現在の段（コスト／置くコア）での使う／使わないをトグルする
    const soulPayBtn = t.closest<HTMLElement>("[data-soulpay]")
    if (soulPayBtn) {
        if (!ui.paying || !view) return true
        const id = String(soulPayBtn.dataset.soulpay)
        if (ui.paying.step !== undefined) {
            togglePayFieldSoulCore(id)
            return true
        }
        const payingId = payingCardId(view, ui.paying)
        const placesCores =
            !payingIsCostOnly(ui.paying) &&
            ui.paying.braveTargetInstanceId === undefined &&
            ui.paying.asMagic !== true &&
            payingId !== undefined &&
            master(payingId).type !== "magic"
        if (ui.paying.soulPayInstanceId !== id) {
            // 必要数が既に満たされているときは[ソウルコア]を足すと超過するため選ばせない
            if (payingRemaining(view, ui.paying) <= 0) {
                showToast(tr`必要数に達しているため[ソウルコア]は使えません`)
                return true
            }
            ui.paying.soulPayInstanceId = id
            ui.paying.soulPayMode = "cost"
        } else if (ui.paying.soulPayMode === "cost") {
            ui.paying.soulPayMode = placesCores ? "maintain" : undefined
            if (!placesCores) ui.paying.soulPayInstanceId = undefined
        } else {
            ui.paying.soulPayInstanceId = undefined
            ui.paying.soulPayMode = undefined
        }
        if (ui.payMode === "auto" && ui.paying.step === undefined && payingRemaining(view, ui.paying) === 0) {
            submitPaying()
        } else {
            rerender()
        }
        return true
    }
    return false
}

function closestData(
    e: Event,
    attr: string,
): HTMLElement | null {
    // 盤面・手札・選択肢の操作はどれもここで押した物を調べるので、観戦中の操作はここと send で止まる
    if (view?.spectating) return null
    return (e.target as HTMLElement).closest<HTMLElement>(`[${attr}]`)
}

// ---- お知らせ（Gitコミット履歴から自動取得） ----

async function init(): Promise<void> {
    // カードデータは弾ごとに分割されているため、結合済みを返すサーバーのAPIから取る
    const langReady = loadLang()
    const cards = (await (await fetch(assetUrl("/api/cards"))).json()) as CardData[]
    await langReady
    byId("name-input").setAttribute("placeholder", tr`プレイヤー`)
    byId("room-input").setAttribute("aria-label", tr`合言葉`)
    byId("btn-status-menu-close").setAttribute("aria-label", tr`閉じる`)
    byId("card-dock-close").setAttribute("aria-label", tr`閉じる`)
    byId("card-dock-zoom").setAttribute("aria-label", tr`カードを拡大`)
    byId("mat-trash-opp").title = tr`トラッシュを開く`
    byId("mat-trash-self").title = tr`トラッシュを開く`
    byId("mat-tegamoto-opp").title = tr`手元を開く`
    byId("mat-tegamoto-self").title = tr`手元を開く`
    const phaseShort: Record<string, string> = {
        start: tr`ス`,
        core: tr`コ`,
        draw: tr`ド`,
        refresh: tr`リ`,
        main: tr`メ`,
        attack: tr`ア`,
        end: tr`エ`,
    }
    for (const el of document.querySelectorAll<HTMLElement>("#phase-bar .phase-step")) {
        const short = phaseShort[el.dataset.phase ?? ""]
        if (short) el.dataset.short = short
    }
    if (lang() === "en") {
        const attr = document.createElement("p")
        attr.className = "lobby-attribution"
        attr.style.cssText = "margin: 16px auto 0; max-width: 600px; font-size: 11px; color: #999; text-align: center;"
        attr.textContent = tr`カードの英文：Battle Spirits Wiki（Fandom）、CC BY-SA`
        byId("lobby").appendChild(attr)
    }
    setCardDb(cards)
    registerCardNames(cards)
    setShowcaseCards(cards)
    // 時代ごとの禁止・制限（一覧表示・事前判定・おまかせ抽選の絞り込み用。取れなくても対戦の判定はサーバー／Worker がする）
    try {
        setBanlistApiData(await (await fetch(assetUrl("/api/banlist"))).json())
    } catch {
        // 時代指定の抽選は候補なしとして止まる（黙って通さない）
    }
    setDeckRecipes(await (await fetch("/api/deck-recipes")).json())
    // ページを読み直した・タブを開き直したときは、こちらから繋いで席に戻る（盤面を描くのにカードデータが要るので、読み終えてから）
    if (inMatch) socket.connect()
    rebuildDeckSelects()
    rememberDeckSelection()
    installRegulationUi()
    byId("deck-select").addEventListener("change", () => renderLobby())
    installLobbyDeckShowcase()
    rememberLobbyInputs()
    setupEffectTooltip(cardButtonAction)

    // お知らせ（Gitコミット履歴）を非同期で取得・表示
    loadChangelog()
    installDisplaySettings()
    installCardDock(cardButtonAction, (handIndex, cardId, option, chosen) => {
        ui.magicTiming = null
        executeHandUsageOption(handIndex, master(cardId), option, chosen)
    })
    installPayStages({ view: () => view, ui, rerender, submitPaying })
    installStatusMenu()
    installSpectate({
        emit: (event, payload) => socket.emit(event, payload),
        on: (event, handler) => socket.on(event, handler),
        connect: (button, action) => {
            cancelWaiting()
            joinMode = "room"
            connectAndRun(button, action)
        },
        view: () => view,
    })
    installSpiritLayout()

    byId("join-btn").addEventListener("click", () => {
        // 2回目の「対戦ルームに入る」は参加の取り消し
        if (joinMode === "room" && (arrival || stopWaiting)) return cancelWaiting()
        const roomId = (byId("room-input") as HTMLInputElement).value.trim() || "room1"
        startWaiting("room", `room:${roomId}`, byId("join-btn"), showRoomWait)
    })

    // ---- ランダムマッチ ----
    byId("random-match-btn").addEventListener("click", () => {
        startWaiting("random", "random", byId("random-match-btn"), showRandomWait)
    })

    byId("random-match-cancel").addEventListener("click", cancelWaiting)

    // ---- 公開ルーム ----
    byId("pub-room-btn").addEventListener("click", () => {
        const pool = `pub:${randomId()}`
        const name = (byId("name-input") as HTMLInputElement).value.trim() || "プレイヤー"
        if (!startWaiting("random", pool, byId("pub-room-btn"), showPubWait, { host: { name } })) return
        myPubPool = pool
        renderLobby()
    })
    byId("pub-room-cancel").addEventListener("click", cancelWaiting)
    document.addEventListener("visibilitychange", syncLobbyPolling)
    syncLobbyPolling()

    // ---- AI対戦 ----
    // 「デッキ選んで対戦する」は選んだAIデッキで、「ランダム対戦する」は押したその場で
    // 範囲内から抽選したデッキで開始する（開始まで何のデッキか分からない。#1281）
    const startAiBattle = (oppDeck: string, startBtn: HTMLElement) => {
        const regErr = checkMyDeckRegulation()
        if (regErr) {
            showToast(trMessage(regErr))
            return
        }
        const name =
            (byId("name-input") as HTMLInputElement).value.trim() || "プレイヤー"
        const myDeck = (byId("deck-select") as HTMLSelectElement).value
        preloadCardArt([...deckCardIdsOf(myDeck), ...deckCardIdsOf(oppDeck)])

        // AI対戦のペイロードを組み立てる
        const payload: Record<string, unknown> = { name, regulation: currentRegulation() }

        // 自分のデッキ
        if (myDeck.startsWith(CUSTOM_DECK_PREFIX)) {
            const deckName = myDeck.slice(CUSTOM_DECK_PREFIX.length)
            const deckCards = customDecks.get(deckName)
            if (!deckCards) {
                showToast(tr`カスタムデッキが見つかりません: ${deckName}`)
                return
            }
            payload.deckCards = deckCards
        } else {
            payload.deck = myDeck
        }

        // AIのデッキ
        if (oppDeck.startsWith(CUSTOM_DECK_PREFIX)) {
            const deckName = oppDeck.slice(CUSTOM_DECK_PREFIX.length)
            const deckCards = customDecks.get(deckName)
            if (!deckCards) {
                showToast(tr`カスタムデッキが見つかりません: ${deckName}`)
                return
            }
            payload.aiDeckCards = deckCards
        } else {
            payload.aiDeck = oppDeck
        }

        // AIの表示名をデッキ名から生成する
        let oppLabel = "AI"
        if (oppDeck.startsWith(CUSTOM_DECK_PREFIX)) {
            oppLabel = `AI（${oppDeck.slice(CUSTOM_DECK_PREFIX.length)}）`
        } else {
            const recipeLabel = deckRecipes[oppDeck]?.label
            const colorMatch = recipeLabel?.match(/^(.+?)デッキ/)
            if (colorMatch) {
                oppLabel = `AI（${colorMatch[1]}）`
            }
        }
        payload.aiName = oppLabel

        cancelWaiting() // 相手を待っている最中に AI戦を選んだら、待ちは取り消す
        joinMode = "ai"
        startLocalAi(startBtn, payload)
    }
    byId("start-ai-btn").addEventListener("click", () => {
        startAiBattle((byId("ai-opp-deck-select") as HTMLSelectElement).value, byId("start-ai-btn"))
    })
    byId("ai-random-start-btn").addEventListener("click", () => {
        const regErr = checkMyDeckRegulation()
        if (regErr) {
            showToast(trMessage(regErr))
            return
        }
        const oppDeck = pickRandomAiDeckValue(currentRegulation())
        if (!oppDeck) {
            // 理由は欄の下の表示と揃える（#1285：未選択／範囲に候補なし等）
            showToast(document.getElementById("ai-deck-random-note")?.textContent || tr`この範囲に選べるデッキがありません`)
            return
        }
        startAiBattle(oppDeck, byId("ai-random-start-btn"))
    })

    byId("btn-return-lobby").addEventListener("click", () => {
        location.reload() // ページリロードで初期状態（ロビー）へ戻る
    })

    byId("hand").addEventListener("click", (e) => {
        // バーストセット・手札から使う効果のバッジが先（カード本体のクリックと区別する）
        const burstBtn = closestData(e, "data-burst-set")
        if (burstBtn) {
            onBurstSetClick(Number(burstBtn.dataset.burstSet))
            return
        }
        const abilityBtn = closestData(e, "data-hand-ability")
        if (abilityBtn) {
            onHandAbilityClick(Number(abilityBtn.dataset.handAbility), String(abilityBtn.dataset.handAbilityEffectId))
            return
        }
        const burstEffectBtn = closestData(e, "data-hand-burst-effect")
        if (burstEffectBtn) {
            onHandBurstEffectClick(Number(burstEffectBtn.dataset.handBurstEffect))
            return
        }
        const el = closestData(e, "data-hand-index")
        if (el) onHandClick(Number(el.dataset.handIndex))
    })

    // 自分のリザーブをクリックしたとき：支払い中ならリザーブから＋1コア、覚醒モード中ならリザーブからコアを移す
    for (const reserveId of ["my-info", "mat-reserve-self"]) {
        byId(reserveId).addEventListener("click", (e) => {
            if (!closestData(e, "data-reserve")) return
            if (!view) return
            if (ui.paying !== null && ui.paying.step !== undefined) {
                assignPayReserve()
                return
            }
            if (ui.awakenTarget === null) return
            const player = view.players[view.you]
            const awakenInst = player.field.spirits.find((s) => s.instanceId === ui.awakenTarget)
            if (!canAwakenFromReserve(view, view.you, awakenInst)) return
            if (player.soulCore?.zone === "reserve" && player.reserve >= 2) {
                ui.awakenSoulPick = { instanceId: ui.awakenTarget, fromInstanceId: AWAKEN_FROM_RESERVE }
                ui.awakenTarget = null
                rerender()
                return
            }
            send({
                type: "awaken",
                instanceId: ui.awakenTarget,
                fromInstanceId: AWAKEN_FROM_RESERVE,
                count: 1,
            })
            ui.awakenTarget = null
        })
    }

    byId("my-spirits").addEventListener("click", (e) => {
        if (tryOpenStateModal(view, e.target)) return
        if (cardButtonAction(e.target as HTMLElement)) return
        // 《煌臨》の対象選択中：候補のスピリットをクリックすると煌臨する
        // ブレイヴの召喚方法の選択中：枠の付いた合体先を押すのは「〇〇に合体」のボタンと同じ
        const braveHostId = ui.braveSummonSelect ? closestData(e, "data-instance-id")?.dataset.instanceId : undefined
        if (braveHostId !== undefined && ui.braveSummonSelect?.candidateIds.includes(braveHostId)) {
            chooseBraveSummon(braveHostId)
            return
        }
        if (ui.kourinSelect !== null) {
            const card = closestData(e, "data-instance-id")
            const targetInstanceId = card ? String(card.dataset.instanceId) : ""
            if (ui.kourinSelect.candidateIds.includes(targetInstanceId)) {
                send(buildKourinAction(ui.kourinSelect, targetInstanceId))
            }
            ui.kourinSelect = null
            rerender()
            return
        }
        // 合体先の選択中：候補のスピリットをクリックすると合体する
        if (ui.combineBrave !== null) {
            const card = closestData(e, "data-instance-id")
            const hostInstanceId = card ? String(card.dataset.instanceId) : ""
            if (ui.combineBrave.candidateIds.includes(hostInstanceId)) {
                // 交換先に反対側のホスト（左右合体）または自身（片方合体）を選んだら、左右の入れ替えとして送る
                const isSelfSwap = ui.combineBrave.exchange && ui.combineBrave.selfSwapHostId === hostInstanceId
                const dual = ui.combineBrave.exchange && view ? imajinDualSwapHosts(view, view.you, ui.combineBrave.braveInstanceId) : null
                const isPartner = dual !== null && ui.combineBrave.fromHostInstanceId !== undefined
                    && hostInstanceId !== ui.combineBrave.fromHostInstanceId
                    && (dual.left.instanceId === hostInstanceId || dual.right.instanceId === hostInstanceId)
                send(isSelfSwap || isPartner
                    ? { type: "swapImajinSlot", braveInstanceId: ui.combineBrave.braveInstanceId }
                    : ui.combineBrave.exchange
                        ? { type: "exchangeBrave", braveInstanceId: ui.combineBrave.braveInstanceId, toInstanceId: hostInstanceId, ...(ui.combineBrave.fromHostInstanceId !== undefined ? { fromHostInstanceId: ui.combineBrave.fromHostInstanceId } : {}) }
                        : { type: "combineBrave", braveInstanceId: ui.combineBrave.braveInstanceId, hostInstanceId })
            }
            ui.combineBrave = null
            rerender()
            return
        }
        // 左右合体の異魔神ブリッジは data-instance-id を持たない。選択候補のときだけブレイヴ個体として渡す
        const bridge = closestData(e, "data-brave-instance-id")
        if (bridge && view?.pendingChoice?.candidates.includes(String(bridge.dataset.braveInstanceId))) {
            onMySpiritClick(String(bridge.dataset.braveInstanceId))
            return
        }
        const el = closestData(e, "data-instance-id")
        if (el) onMySpiritClick(String(el.dataset.instanceId))
    })

    byId("opp-spirits").addEventListener("click", (e) => {
        if (tryOpenStateModal(view, e.target)) return
        const el = closestData(e, "data-instance-id")
        if (el) onOppSpiritClick(String(el.dataset.instanceId))
    })

        // ネクサスは通常操作の対象外だが、pendingChoiceの候補になる場合と支払いモード中はコア割り当て対象になる
    byId("my-nexuses").addEventListener("click", (e) => {
        if (tryOpenStateModal(view, e.target)) return
        if (cardButtonAction(e.target as HTMLElement)) return
        const el = closestData(e, "data-instance-id")
        if (!el) return
        const instanceId = String(el.dataset.instanceId)
        if (tryResolveChoice(instanceId)) return
        // ブレイヴの召喚方法の選択中：創界神ネクサスへの直接合体（神話ブレイヴ）
        if (ui.braveSummonSelect?.candidateIds.includes(instanceId)) {
            chooseBraveSummon(instanceId)
            return
        }
        // 合体・交換先の選択中：創界神ネクサスへ合体・交換する（神話ブレイヴ）
        if (ui.combineBrave !== null) {
            if (ui.combineBrave.candidateIds.includes(instanceId)) {
                send(ui.combineBrave.exchange
                    ? { type: "exchangeBrave", braveInstanceId: ui.combineBrave.braveInstanceId, toInstanceId: instanceId, ...(ui.combineBrave.fromHostInstanceId !== undefined ? { fromHostInstanceId: ui.combineBrave.fromHostInstanceId } : {}) }
                    : { type: "combineBrave", braveInstanceId: ui.combineBrave.braveInstanceId, hostInstanceId: instanceId })
            }
            ui.combineBrave = null
            rerender()
            return
        }
        // 《煌臨》の対象選択中：候補のネクサス・場のマジックをクリックすると煌臨する（F3435-11）
        if (ui.kourinSelect !== null) {
            if (ui.kourinSelect.candidateIds.includes(instanceId)) {
                send(buildKourinAction(ui.kourinSelect, instanceId))
            }
            ui.kourinSelect = null
            rerender()
            return
        }
        // コアを動かせない創界神ネクサス。スマホのメインステップでは下の欄（cardDock）が先に受け取り、同じ文をそこに出す
        if (el.dataset.coreNote !== undefined) return showToast(el.dataset.coreNote)
        if (ui.paying !== null) {
            assignPayCore(instanceId)
            return
        }
        // [ソウルコア]の1:1交換モード中: クリックしたネクサスと交換する（通常コア1個以上必要）
        if (ui.soulSwapSelect !== null && view) {
            const from = ui.soulSwapSelect.fromInstanceId
            const target = view.players[view.you].field.nexuses.find((n) => n.instanceId === instanceId)
            if (target && target.cores >= 1) {
                ui.soulSwapSelect = null
                send({ type: "swapSoulCore", fromInstanceId: from, toInstanceId: instanceId })
            }
            return
        }
    })
    // リザーブ／トラッシュのコアが選択待ちの候補になっているとき（removeCores で取り先を1個ずつ選ぶ）にクリックで選ぶ
    for (const infoId of ["opp-info", "my-info", "mat-reserve-opp", "mat-reserve-self", "mat-trash-opp", "mat-trash-self", "my-burst"]) {
        byId(infoId).addEventListener("click", (e) => {
            if (infoId === "my-burst" && cardButtonAction(e.target as HTMLElement)) return // 「発動する」ボタン（flashActivate）
            const zone = closestData(e, "data-corezone")
            if (!zone) return
            tryResolveChoice(String(zone.dataset.corezone))
        })
    }

    byId("opp-nexuses").addEventListener("click", (e) => {
        if (tryOpenStateModal(view, e.target)) return
        const el = closestData(e, "data-instance-id")
        if (el) tryResolveChoice(String(el.dataset.instanceId))
    })

    byId("btn-attack-phase").addEventListener("click", () =>
        send({ type: "nextPhase" }),
    )
    byId("btn-end-turn").addEventListener("click", () =>
        send({ type: "endTurn" }),
    )
    byId("btn-take-life").addEventListener("click", () =>
        send({ type: "takeLife" }),
    )
    byId("btn-pass").addEventListener("click", () => send({ type: "pass" }))
    // 降参は押し間違えると対戦が終わってしまうため、必ず確認をはさむ
    byId("btn-surrender").addEventListener("click", () => {
        if (!window.confirm(tr`本当に降参しますか？\n相手の勝利になります。`)) return
        send({ type: "surrender" })
    })
    const payModeBtn = byId("btn-pay-mode")
    payModeBtn.textContent = payModeLabel(ui.payMode)
    payModeBtn.title = payModeHint(ui.payMode)
    payModeBtn.addEventListener("click", () => {
        ui.payMode = ui.payMode === "auto" ? "manual" : "auto"
        savePayMode(ui.payMode)
        payModeBtn.textContent = payModeLabel(ui.payMode)
        payModeBtn.title = payModeHint(ui.payMode)
        if (view) rerender()
    })
    installOracleMode(byId("btn-oracle-mode"), emitAction)
    byId("chk-pay-to-negate").addEventListener("change", (e) => {
        const checked = (e.target as HTMLInputElement).checked
        send({ type: "setPayToNegate", enabled: checked })
    })
    byId("btn-attack-player").addEventListener("click", () => {
        if (ui.coAttack) {
            sendAttack(ui.coAttack.attackerInstanceId, ui.coAttack.targetSpiritInstanceId, [...ui.coAttack.coAttackerInstanceIds])
            ui.coAttack = null
            return
        }
        if (!ui.directedAttack) return
        sendAttack(ui.directedAttack.attackerInstanceId)
        ui.directedAttack = null
    })
    byId("btn-confirm-pay").addEventListener("click", () => {
        submitPaying()
        rerender()
    })
    // 代替コストの操作（手札破棄の減量＝dec／デッキ破棄の切り替え＝toggle）。
    // ボタンは支払いバナー内に描画される
    byId("targeting-info").addEventListener("click", (e) => {
        const btn = closestData(e, "data-altpay")
        if (!btn) return
        changeAltPay(String(btn.dataset.altpay) === "dec" ? -1 : 1)
    })
    // リザーブの[ソウルコア]の使い方（使わない/コスト支払い/維持コア。2026-10-06 3択化）
    byId("targeting-info").addEventListener("click", (e) => {
        const btn = closestData(e, "data-souluse")
        if (!btn || !ui.paying) return
        const mode = String(btn.dataset.souluse)
        ui.paying.useSoulCore = mode === "cost"
        ui.paying.placeSoulCore = mode === "maintain"
        if (view && ui.paying.step !== undefined) {
            onPaySoulCoreToggle(view, ui.paying)
            updatePayUi(view, ui.paying)
            return
        }
        rerender()
    })
    byId("targeting-info").addEventListener("click", (e) => {
        if (!closestData(e, "data-payreset") || !ui.paying) return
        ui.paying.assigned = {}
        rerender()
    })
    // kind:"payAssistByExhaust"（BS16-021）：疲労させて肩代わりする候補のオン/オフ切り替え（PC は #targeting-info、スマホは #choice-options の支払い欄内）
    for (const host of [byId("targeting-info"), byId("choice-options")]) {
        host.addEventListener("click", (e) => {
            const btn = closestData(e, "data-shinsokuassist")
            if (!btn || !ui.paying) return
            const id = String(btn.dataset.shinsokuassist)
            const list = (ui.paying.shinsokuAssistInstanceIds ??= [])
            const at = list.indexOf(id)
            if (at !== -1) list.splice(at, 1)
            else {
                if (view && payingStageNeeds(view, ui.paying).cost <= 0) {
                    const assistCard = payingCardId(view, ui.paying)
                    const cand = assistCard === undefined ? undefined : payAssistCandidates(view, view.you, { cardId: assistCard, flash: view.isFlashTiming }).find((x) => x.instanceId === id)
                    if (cand?.exactPerCost === true) return
                }
                list.push(id)
            }
            rerender()
        })
        // kind:"summonPayOff"：破壊して払ったものとして扱う個体の選択（1つだけ。もう一度押すと外す）
        host.addEventListener("click", (e) => {
            const btn = closestData(e, "data-payoff")
            if (!btn || !ui.paying) return
            const id = String(btn.dataset.payoff)
            if (ui.paying.payOffInstanceId === id) delete ui.paying.payOffInstanceId
            else ui.paying.payOffInstanceId = id
            rerender()
        })
    }
    // BS08ビクティム（handDiscard）：支払いの欄を開く前の手札破棄選択の確定・中止
    byId("choice-options").addEventListener("click", (e) => {
        if (closestData(e, "data-extra-discard-done")) {
            const pick = ui.extraDiscardPick
            if (!pick || pick.optional !== true) return
            ui.extraDiscardPick = null
            pick.resume(pick.picked)
            return
        }
        if (closestData(e, "data-extra-discard-cancel")) {
            if (!ui.extraDiscardPick) return
            ui.extraDiscardPick = null
            rerender()
        }
    })
    byId("btn-cancel-target").addEventListener("click", () => {
        ui.targeting = null
        ui.awakenTarget = null
        ui.awakenSoulPick = null
        ui.paying = null
        ui.directedAttack = null
        ui.coAttack = null
        ui.blockTarget = null
        ui.battleSwapSummon = null
        ui.braveSummonSelect = null
        ui.altSummonSelect = null
        ui.combineBrave = null
        ui.kourinSelect = null
        ui.exReductionSelect = null
        ui.soulCoreOnlySelect = null
        ui.extraDiscardPick = null
        ui.magicConfirm = null
        ui.magicTiming = null
        ui.abilitySelect = null
        ui.soulSwapSelect = null
        ui.burstResetConfirm = null
        ui.rebirthConfirm = null
        rerender()
    })
    byId("btn-skip-choice").addEventListener("click", () => {
        ui.stepper = null
        ui.choiceMoreKey = null
        ui.choiceMoreOpen = false
        ui.choiceFilter = ""
        ui.paying = null
        send({ type: "resolveChoice" })
    })
    byId("choice-options").addEventListener("input", (e) => {
        const input = (e.target as HTMLElement).closest<HTMLInputElement>("input[data-choice-filter]")
        if (!input) return
        ui.choiceFilter = input.value
        const list = byId("choice-options").querySelector<HTMLElement>("[data-choice-filter-list]")
        if (!list) return
        let shown = 0
        for (const btn of list.querySelectorAll<HTMLButtonElement>("button[data-option]")) {
            const match = matchesChoiceFilter(btn.dataset.option ?? "", ui.choiceFilter)
            btn.hidden = !match
            if (match) shown++
        }
        const empty = list.querySelector<HTMLElement>(".choice-filter-empty")
        if (empty) empty.hidden = shown > 0
    })
    byId("choice-options").addEventListener("click", onPayStageClick)
    byId("choice-options").addEventListener("click", (e) => {
        if (view && ui.rebirthConfirm !== null) {
            const t = e.target as HTMLElement
            const instanceId = ui.rebirthConfirm
            const pick = rebirthFlashPick(view, instanceId)
            if (t.closest("[data-pick-confirm]")) {
                ui.rebirthConfirm = null
                send({ type: "rebirthFlash", instanceId })
            } else if (t.closest("[data-skip-choice]")) ui.rebirthConfirm = null
            else if (pick) onCardPickClick(t, { ...view, cardPick: pick }, send, startChoicePaying)
            e.stopImmediatePropagation()
            rerender()
            return
        }
        if (view && onCardPickClick(e.target as HTMLElement, view, send, startChoicePaying)) {
            rerender()
            return
        }
        // 覚醒の[ソウルコア]／通常コア選択（ui.awakenSoulPick）
        const awakenSoulEl = closestData(e, "data-awaken-soul")
        if (awakenSoulEl && ui.awakenSoulPick) {
            const { instanceId, fromInstanceId } = ui.awakenSoulPick
            const pick = awakenSoulEl.dataset.awakenSoul
            ui.awakenSoulPick = null
            if (pick === "soul" || pick === "normal") {
                send({ type: "awaken", instanceId, fromInstanceId, count: 1, includeSoulCore: pick === "soul" })
            }
            rerender()
            return
        }
        // バーストの再セット確認（ui.burstResetConfirm）。サーバーへのpendingChoiceではなく
        // クライアント側だけの確認状態なので、他のdata-optionより先に判定する
        const burstConfirmEl = closestData(e, "data-burst-confirm")
        if (burstConfirmEl && ui.burstResetConfirm) {
            const { handIndex, fromTegamoto } = ui.burstResetConfirm
            const answer = burstConfirmEl.dataset.burstConfirm
            ui.burstResetConfirm = null
            if (answer === "yes") send({ type: "setBurst", handIndex, ...(fromTegamoto ? { fromTegamoto: true as const } : {}) })
            rerender()
            return
        }
        // コア取り除き spread のドック（#927）。−／＋・すべて戻すは予定を動かすだけ、
        // 「確定する」で自動送信を始め、続きは状態が届くたびに driveCoreSpread が送る
        const pcSpread = view?.pendingChoice
        if (pcSpread?.coreSpread && pcSpread.pid === view?.you) {
            // 帯の「▴ 一覧」／「▾ 一覧」：一覧の開閉だけ（予定は動かさない）
            if (closestData(e, "data-spread-toggle")) {
                ui.coreSpreadOpen = !ui.coreSpreadOpen
                rerender()
                return
            }
            const stepSpread = closestData(e, "data-spread-step")
            if (stepSpread) {
                ui.coreSpreadPlan = stepSpreadPlan(view, pcSpread, ui.coreSpreadPlan, String(stepSpread.dataset.spreadStep), Number(stepSpread.dataset.delta))
                ui.coreSpreadAuto = false
                rerender()
                return
            }
            if (closestData(e, "data-spread-reset")) {
                ui.coreSpreadPlan = null
                ui.coreSpreadAuto = false
                rerender()
                return
            }
            if (closestData(e, "data-spread-submit")) {
                ui.coreSpreadAuto = true
                driveCoreSpread(view, ui, send)
                rerender()
                return
            }
        }
        // 【烈神速】の配分画面。−／＋ は表示だけ動かし、送るのは「この配分で置く」のときだけ
        const pcNow = view?.pendingChoice
        if (pcNow?.distributeCores) {
            const stepAlloc = closestData(e, "data-alloc")
            if (stepAlloc) {
                ui.coreAlloc = stepCoreAlloc(pcNow, ui.coreAlloc ?? {}, String(stepAlloc.dataset.alloc), Number(stepAlloc.dataset.delta))
                rerender()
                return
            }
            if (closestData(e, "data-alloc-toggle")) {
                ui.coreAllocOpen = !ui.coreAllocOpen
                rerender()
                return
            }
            if (closestData(e, "data-alloc-reset")) {
                ui.coreAlloc = null
                rerender()
                return
            }
            if (closestData(e, "data-alloc-submit")) {
                const allocation = coreAllocAnswer(pcNow, ui.coreAlloc ?? {})
                ui.coreAlloc = null
                ui.coreAllocOpen = false
                send({ type: "resolveChoice", allocation })
                return
            }
        }
        // 支払いのシートの中の「召喚しない」（#745）。外の「選ばない」と同じく、選択待ちを断る
        if (closestData(e, "data-skip-choice")) {
            ui.stepper = null
            ui.choiceMoreKey = null
            ui.choiceMoreOpen = false
            ui.choiceFilter = ""
            ui.paying = null
            send({ type: "resolveChoice" })
            return
        }
        // 候補が多い選択肢（PendingChoice.leadOptions）の「ほかの候補から選ぶ」／「戻る」
        const moreEl = closestData(e, "data-choice-more")
        if (moreEl) {
            ui.choiceMoreOpen = moreEl.dataset.choiceMore === "open"
            ui.choiceFilter = ""
            rerender()
            return
        }
        // 増減式の選択（PendingChoice.stepper）の −／＋。表示を1つ動かして描き直すだけで、
        // サーバーへ送るのは「決定」を押したとき（data-option）だけ
        const stepEl = closestData(e, "data-stepper")
        if (stepEl) {
            const max = (view?.pendingChoice?.options ?? []).length - 1
            const next = (ui.stepper ?? 0) + (stepEl.dataset.stepper === "+" ? 1 : -1)
            ui.stepper = Math.max(0, Math.min(max, next))
            rerender()
            return
        }
        const optionEl = closestData(e, "data-option")
        if (optionEl) {
            ui.stepper = null
            ui.choiceMoreKey = null
            ui.choiceMoreOpen = false
            ui.choiceFilter = ""
            const option = String(optionEl.dataset.option)
            // 「ブレイヴを残す」（BRAVE.md §6.3）は、置くコアをフィールドからも選べるので支払いモードへ入る。
            // そのまま確定すればリザーブから払われる
            // 【迷彩】・効果のコスト。リザーブだけで払えて[ソウルコア]の選択も無いなら、そのまま送る（サーバーが自動で払う）
            const pc = view?.pendingChoice
            const meisai = pc?.meisaiPay ? { cardId: pc.meisaiPay.targetCardId, need: pc.meisaiPay.need, effectCost: false } : pc?.effectCostPay ? { cardId: pc.effectCostPay.sourceCardId, need: pc.effectCostPay.need + (pc.effectCostPay.keepByOption?.[(pc.options ?? []).indexOf(option)] ?? pc.effectCostPay.keep ?? 0), effectCost: true } : undefined
            if (meisai && view) {
                const me = view.players[view.you]
                const soulSelectable = me.soulCore !== null && me.soulCore.zone !== "trash" && me.soulCore.zone !== "removed"
                // 効果による召喚・配置（置く数の選択つき）は、[ソウルコア]以外のリザーブだけで払えるなら送り、足りなければ選んだ置く数のまま2段の画面で開く
                const summonPlace = pc?.effectCostPay?.keepByOption !== undefined
                const reservePool = me.reserve - (me.soulCore?.zone === "reserve" ? 1 : 0)
                if (!pc?.effectCostPay?.requireSoulCore && (pc?.effectCostPay?.reserveOnly || (summonPlace ? ui.payMode === "auto" && reservePool >= meisai.need : !soulSelectable && ui.payMode === "auto" && me.reserve >= meisai.need))) {
                    send({ type: "resolveChoice", option })
                    return
                }
                if (summonPlace) {
                    openEffectSummonPay(view, Math.max(0, (pc?.options ?? []).indexOf(option)))
                    rerender()
                    return
                }
                ui.targeting = null
                ui.awakenTarget = null
                ui.combineBrave = null
                ui.kourinSelect = null
                ui.paying = { handIndex: -1, forMeisai: { option, cardId: meisai.cardId, need: meisai.need, ...(meisai.effectCost ? { effectCost: true as const } : {}) }, assigned: {}, discardHandIndices: [], millPay: 0, shinsokuAssistInstanceIds: [] }
                initStagedPay(view, ui.paying)
                rerender()
                return
            }
            const keep = view?.pendingChoice?.braveKeep
            if (keep && view && option === "残す") {
                openBravePay(view, { forBraveKeep: { option, cardId: keep.cardId, need: keep.need } })
                rerender()
                return
            }
            send({ type: "resolveChoice", option })
            return
        }
        const orderEl = closestData(e, "data-order-key")
        if (orderEl) {
            toggleOrderPick(orderEl.dataset.orderKey ?? "")
            rerender()
            return
        }
        if (closestData(e, "data-order-confirm")) {
            // 振った順番を1回で全部送る（#1784。1枚ずつ送ると残りのカードが一瞬見える）
            send({ type: "resolveChoice", order: takeOrderPicks() })
            return
        }
        const altEl = closestData(e, "data-alt-summon")
        if (altEl && ui.altSummonSelect) {
            const choice = altEl.dataset.altSummon
            const { handIndex, cardId } = ui.altSummonSelect
            ui.altSummonSelect = null
            // "normal"＝通常どおりコストを払う。それ以外はデッキの下に戻すネクサスの instanceId
            tryPlay(handIndex, master(cardId), undefined, undefined, undefined, undefined,
                choice === "normal" ? undefined : [choice!])
            return
        }
        const braveEl = closestData(e, "data-brave-summon")
        if (braveEl && ui.braveSummonSelect) {
            chooseBraveSummon(braveEl.dataset.braveSummon!)
            return
        }
        const confirmOptEl = closestData(e, "data-magic-confirm-option")
        if (confirmOptEl && ui.magicConfirm?.options) {
            const { handIndex, cardId, options } = ui.magicConfirm
            const opt = options[Number(confirmOptEl.dataset.magicConfirmOption)]
            ui.magicConfirm = null
            if (opt) executeHandUsageOption(handIndex, master(cardId), opt, options.length >= 2)
            return
        }
        const magicConfirmEl = closestData(e, "data-magic-confirm")
        if (magicConfirmEl && ui.magicConfirm) {
            const { handIndex, cardId, inFlash, fromTegamoto, fromTegamotoFaceDown } = ui.magicConfirm
            const action = magicConfirmEl.dataset.magicConfirm
            ui.magicConfirm = null
            if (action === "cancel") {
                rerender()
                return
            }
            const card = master(cardId)
            if (action === "summon") {
                proceedHandSummon(handIndex, card, undefined, undefined, fromTegamoto, undefined, fromTegamotoFaceDown)
            } else if (action === "main" || action === "flash") {
                startMagic(handIndex, card, action, true, fromTegamoto, fromTegamotoFaceDown)
            } else {
                startMagic(handIndex, card, magicUseTiming(card, inFlash, undefined, view ?? undefined, view?.you) ?? "flash", false, fromTegamoto, fromTegamotoFaceDown)
            }
            return
        }
        const abilityPickEl = closestData(e, "data-ability-pick")
        if (abilityPickEl && ui.abilitySelect) {
            const instanceId = String(abilityPickEl.dataset.abilityPick)
            const effectId = String(abilityPickEl.dataset.effect)
            ui.abilitySelect = null
            send({ type: "activateAbility", instanceId, effectId })
            return
        }
        const abilityCancelEl = closestData(e, "data-ability-cancel")
        if (abilityCancelEl && ui.abilitySelect) {
            ui.abilitySelect = null
            rerender()
            return
        }
        const soulOnlyEl = closestData(e, "data-soulonly")
        if (soulOnlyEl && ui.soulCoreOnlySelect) {
            const { handIndex, fromTegamoto, fromTegamotoFaceDown, cardId, targetInstanceId } = ui.soulCoreOnlySelect
            ui.soulCoreOnlySelect = null
            if (soulOnlyEl.dataset.soulonly === "yes") {
                send({ type: "castMagic", handIndex, ...(fromTegamotoFaceDown ? { fromTegamotoFaceDown } : fromTegamoto ? { fromTegamoto } : {}), ...(targetInstanceId ? { targetInstanceId } : {}), ...(ui.magicTiming ? { timing: ui.magicTiming } : {}), useSoulCoreOnly: true })
            } else {
                // 「通常どおり」を選んだ済み（再入しない）。継召を持つカードならここから選択モードへ入る
                tryPlay(handIndex, master(cardId), targetInstanceId, undefined, undefined, undefined, undefined, undefined, true, undefined, fromTegamoto, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, fromTegamotoFaceDown)
            }
            return
        }
        const exAskEl = closestData(e, "data-ex-ask")
        if (exAskEl && ui.exReductionSelect?.kind === "exReduction") {
            if (exAskEl.dataset.exAsk === "yes") {
                ui.exReductionSelect.phase = "select"
                rerender()
            } else {
                const { handIndex, fromTegamoto, fromTegamotoFaceDown, cardId, targetInstanceId } = ui.exReductionSelect
                ui.exReductionSelect = null
                // 空配列＝「使わない」を選んだ済み（選択モードへ再入しない）
                tryPlay(handIndex, master(cardId), targetInstanceId, undefined, undefined, undefined, undefined, [], undefined, undefined, fromTegamoto, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, fromTegamotoFaceDown)
            }
            return
        }
        const exGroupEl = closestData(e, "data-ex-group")
        if (exGroupEl && ui.exReductionSelect && view) {
            const sel = ui.exReductionSelect
            const group = sel.groups[Number(exGroupEl.dataset.exGroup)]
            if (group) {
                if (sel.kind === "exReduction") {
                    const card = master(sel.cardId)
                    const others = exReductionPickedIndices(sel.groups.filter((g) => g !== group))
                    const cur = exReductionEffectiveCount(card, exReductionSymbolsFor(view, [...others, ...group.indices.slice(0, group.count)]))
                    const nxt = exReductionEffectiveCount(card, exReductionSymbolsFor(view, [...others, ...group.indices.slice(0, group.count + 1)]))
                    group.count = nxt > cur ? group.count + 1 : 0
                } else {
                    const total = extraExcludeCountSum(view, view.you, master(sel.cardId), exReductionPickedIndices(sel.groups))
                    group.count = group.count < group.indices.length && total < sel.requiredCount ? group.count + 1 : 0
                }
            }
            rerender()
            return
        }
        const exConfirmEl = closestData(e, "data-ex-confirm")
        if (exConfirmEl && ui.exReductionSelect && view) {
            const sel = ui.exReductionSelect
            const picked = exReductionPickedIndices(sel.groups)
            if (sel.kind === "exReduction") {
                const { handIndex, fromTegamoto, fromTegamotoFaceDown, cardId, targetInstanceId } = sel
                ui.exReductionSelect = null
                tryPlay(handIndex, master(cardId), targetInstanceId, undefined, undefined, undefined, undefined, picked.length > 0 ? picked : [], undefined, undefined, fromTegamoto, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, fromTegamotoFaceDown)
            } else if (extraExcludeSatisfies(view, view.you, master(sel.cardId), picked, sel.requiredCount)) {
                ui.exReductionSelect = null
                sel.resume(picked)
            }
            return
        }
    })
    
    byId("btn-toggle-log").addEventListener("click", () => {
        const panel = byId("log-panel")
        panel.classList.toggle("hidden")
    })
    byId("btn-close-log").addEventListener("click", () => {
        byId("log-panel").classList.add("hidden")
    })
    
    byId("btn-bug-report").addEventListener("click", () => {
        // 現在のゲームコンテキストをlocalStorageに保存してバグ報告画面へ渡す
        if (view) {
            const uiMode = ui.targeting ? "targeting" 
                           : ui.awakenTarget ? "awakenTarget" 
                           : ui.paying ? "paying" 
                           : ui.directedAttack ? "directedAttack" 
                           : ui.exReductionSelect ? "exReductionSelect" 
                           : "normal"
            const clientContext = {
                phase: view.phase,
                turn: view.turn,
                uiMode: uiMode,
                lastError: lastErrorText
            }
            const bugReportData = {
                gameId: view.gameId,
                you: view.you,
                clientContext
            }
            localStorage.setItem("bs_bug_report_context", JSON.stringify(bugReportData))
        }
        window.open("/bugreport.html", "_blank")
    })
    
    byId("btn-toggle-trash").addEventListener("click", () => {
        byId("trash-panel").classList.toggle("hidden")
        rerender()
    })
    const selectTrashTab = (tab: TrashTab): void => {
        activeTrashTab = tab
        byId("tab-my-trash").classList.toggle("active", tab === "mine")
        byId("tab-opp-trash").classList.toggle("active", tab === "opp")
        byId("tab-my-excluded").classList.toggle("active", tab === "myExcluded")
        byId("tab-opp-excluded").classList.toggle("active", tab === "oppExcluded")
    }
    // PC のマットのトラッシュの枠から、その側のタブで開く
    for (const [id, tab] of [["mat-trash-self", "mine"], ["mat-trash-opp", "opp"]] as const) {
        byId(id).addEventListener("click", (e) => {
            // コア選択の候補として押したときは、中身を開かず選択を優先する
            if ((e.target as HTMLElement).closest("[data-corezone]")) return
            selectTrashTab(tab)
            byId("trash-panel").classList.remove("hidden")
            rerender()
        })
    }
    byId("btn-close-trash").addEventListener("click", () => byId("trash-panel").classList.add("hidden"))
    byId("trash-content").addEventListener("click", (e) => {
        const target = e.target as HTMLElement
        const accelBtn = target.closest<HTMLButtonElement>("[data-trash-accel]")
        if (accelBtn) {
            const idx = Number(accelBtn.dataset.trashAccel)
            const effectId = accelBtn.dataset.trashAccelEffectId
            if (!Number.isInteger(idx) || !effectId) return
            byId("trash-panel").classList.add("hidden")
            onTrashAccelClick(idx, effectId)
            return
        }
        const handlers = [
            ["[data-trash-kourin]", "trashKourin", onTrashKourinClick],
            ["[data-trash-magic]", "trashMagic", onTrashMagicClick],
            ["[data-trash-deploy]", "trashDeploy", startTrashDeploy],
            ["[data-trash-summon]", "trashSummon", startTrashSummon],
        ] as const
        for (const [sel, key, fn] of handlers) {
            const btn = target.closest<HTMLButtonElement>(sel)
            if (!btn) continue
            const idx = Number(btn.dataset[key])
            if (!Number.isInteger(idx)) return
            byId("trash-panel").classList.add("hidden")
            fn(idx)
            return
        }
    })
    for (const [id, tab] of [["tab-my-trash", "mine"], ["tab-opp-trash", "opp"], ["tab-my-excluded", "myExcluded"], ["tab-opp-excluded", "oppExcluded"]] as const) {
        byId(id).addEventListener("click", () => {
            selectTrashTab(tab)
            rerender()
        })
    }

    // 手元 UI
    for (const [id, tab] of [["btn-my-tegamoto", "mine"], ["btn-opp-tegamoto", "opp"]] as const) {
        byId(id).addEventListener("click", () => {
            activeTegamotoTab = tab
            byId("tab-my-tegamoto").classList.toggle("active", tab === "mine")
            byId("tab-opp-tegamoto").classList.toggle("active", tab === "opp")
            byId("tegamoto-panel").classList.remove("hidden")
            rerender()
        })
    }
    // スマホの「手元 N」の欄（ui/mat.ts）。開く処理は上の2つのボタンのまま
    byId("mat-tegamoto-self").addEventListener("click", () => byId("btn-my-tegamoto").click())
    byId("mat-tegamoto-opp").addEventListener("click", () => byId("btn-opp-tegamoto").click())
    byId("btn-close-tegamoto").addEventListener("click", () => {
        byId("tegamoto-panel").classList.add("hidden")
    })
    byId("tab-my-tegamoto").addEventListener("click", () => {
        activeTegamotoTab = "mine"
        byId("tab-my-tegamoto").classList.add("active")
        byId("tab-opp-tegamoto").classList.remove("active")
        rerender()
    })
    byId("tab-opp-tegamoto").addEventListener("click", () => {
        activeTegamotoTab = "opp"
        byId("tab-opp-tegamoto").classList.add("active")
        byId("tab-my-tegamoto").classList.remove("active")
        rerender()
    })
    
    // 手元からのマジック使用・スピリット/ブレイヴの召喚（一覧 tegamotoUsageOptions / tegamotoFaceDownUsageOptions 経由に統一）
    byId("tegamoto-content").addEventListener("click", (e) => {
        if (activeTegamotoTab !== "mine") return
        const faceDownEl = closestData(e, "data-tegamoto-face-down-index")
        if (faceDownEl && view) {
            byId("tegamoto-panel").classList.add("hidden")
            onTegamotoFaceDownClick(Number(faceDownEl.dataset.tegamotoFaceDownIndex))
            return
        }
        const cardEl = closestData(e, "data-tegamoto-index")
        if (cardEl && view) {
            byId("tegamoto-panel").classList.add("hidden")
            onTegamotoClick(Number(cardEl.dataset.tegamotoIndex))
        }
    })

    // UI点検ページ（dev/ui-gallery.js）が入室ボタンを押す前に、初期化が終わったかを見る印。
    // カードデータの取得が遅いと、固定の待ち時間では押しても反応しないことがあった（#1717）
    ;(window as unknown as { __bsReady?: true }).__bsReady = true
}

installPcThemeSwitcher()
void init()

// 表示の設定（上の「⚙ 表示」で開く）。<html> の data 属性で CSS を切り替え、その端末に覚える
// brave：合体したブレイヴを art＝イラストだけ／full＝カード全体。frame：スピリットの色の縁 on／off
function installDisplaySettings(): void {
    // hand・menuside はスマホだけで使う（片手で操作する手に合わせる。2026-11-25 ユーザー案）
    const settings = { brave: { key: "bs.braveStyle", values: ["art", "full"] }, frame: { key: "bs.frameStyle", values: ["on", "off"] }, vfx: { key: "bs.pcVfx", values: ["on", "minimal", "off"] }, hand: { key: "bs.handStyle", values: ["center", "left", "right"] }, menuside: { key: "bs.menuSide", values: ["right", "left"] } } as const
    const apply = (name: keyof typeof settings, value: string) => {
        document.documentElement.dataset[name] = value
        const radio = document.querySelector<HTMLInputElement>(`input[name="${name}-style"][value="${value}"]`)
        if (radio) radio.checked = true
    }
    for (const name of Object.keys(settings) as (keyof typeof settings)[]) {
        const { key, values } = settings[name]
        let saved: string | null = null
        try {
            saved = localStorage.getItem(key)
        } catch {
            // 保存できない環境では毎回既定から始める
        }
        apply(name, saved !== null && (values as readonly string[]).includes(saved) ? saved : values[0])
        for (const radio of document.querySelectorAll<HTMLInputElement>(`input[name="${name}-style"]`)) {
            radio.addEventListener("change", () => {
                apply(name, radio.value)
                try {
                    localStorage.setItem(key, radio.value)
                } catch {
                    // 保存できなくても、この画面では切り替わる
                }
            })
        }
    }
    const btn = byId("btn-display-settings")
    const panel = byId("display-settings")
    btn.addEventListener("click", () => {
        const open = panel.classList.toggle("hidden") === false
        btn.setAttribute("aria-expanded", String(open))
    })
    document.addEventListener("click", (e) => {
        if (panel.classList.contains("hidden") || (e.target as HTMLElement).closest(".display-settings-wrap")) return
        panel.classList.add("hidden")
        btn.setAttribute("aria-expanded", "false")
    })
    installVfxTestPanel()
}
