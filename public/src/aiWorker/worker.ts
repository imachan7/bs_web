// AI戦をブラウザの中で動かす Web Worker。エンジンと AI はサーバーと同じコードを束ねたもの。
// メッセージの名前は socket のイベントに合わせてある（startAi／action を受け、joined／state／errorMessage を返す）ので、
// main.ts は相手がサーバーでも Worker でも同じハンドラで受ける。
// AI戦は対戦開始の9割近くを占め、サーバーで動かすと接続を張っている間ずっと Cloud Run の課金が続く（docs/ops/DEPLOY_CLOUDRUN.md §5）
import type { GameAction, GameState } from "../../../server/src/type"
import { viewFor } from "../../../server/src/logic/GameState"
import { handleAction } from "../../../server/src/logic/GameEngine"
import { pumpAi } from "../../../server/src/ai/runner"
import { createStartedGame, resolveDeckSpec } from "../../../server/src/matchSetup"
import { parseRegulation } from "../../../shared/rules/regulation"

type StartAiPayload = {
    name?: string
    deck?: string
    deckCards?: Record<string, number>
    aiName?: string
    aiDeck?: string
    aiDeckCards?: Record<string, number>
    regulation?: unknown
}

let game: GameState | null = null

const post = (event: string, payload?: unknown): void => self.postMessage({ event, payload })

// 人間（p1）へ状態を送り、AI（p2）が打てる手を打ち切るまで進める（1手ごとに再びここへ戻る）
function publish(): void {
    if (!game) return
    post("state", viewFor(game, { kind: "player", pid: "p1" }))
    pumpAi(game, "p2", {
        isActive: () => true,
        onStateChanged: publish,
        onGiveUp: (message, stack) => reportCrash(message, stack ?? ""),
    })
}

function startAi(payload: StartAiPayload): void {
    if (game) return
    const parsedRegulation = parseRegulation(payload?.regulation)
    if ("error" in parsedRegulation) return post("errorMessage", parsedRegulation.error)
    const mine = resolveDeckSpec(payload?.deck, payload?.deckCards, parsedRegulation.regulation)
    if ("error" in mine) return post("errorMessage", mine.error)
    const theirs = resolveDeckSpec(payload?.aiDeck, payload?.aiDeckCards, parsedRegulation.regulation)
    if ("error" in theirs) return post("errorMessage", `AIの${theirs.error}`)
    game = createStartedGame(
        "ai-local",
        { p1: String(payload?.name || "プレイヤー"), p2: String(payload?.aiName || "AI").slice(0, 20) },
        { p1: mine.deck, p2: theirs.deck },
    )
    post("joined", { playerId: "p1", roomId: "ai-local" })
    publish()
}

// エンジンや AI の例外と、AI の手詰まり（pumpAi の onGiveUp）を、直前のログと一緒に main.ts へ渡す（main.ts がバグ報告として送る）。
// サーバーで動いていた頃はどちらもサーバーのログに残っていたが、Worker の中で起きたことは利用者のブラウザにしか出ない
function reportCrash(message: string, stack: string): void {
    post("crash", { message, stack, turn: game?.turn, phase: game?.phase, logTail: game?.log.slice(-40) ?? [] })
}

// AI の手は setTimeout の中で進むので、呼び出しごとの try/catch ではなく Worker 全体の onerror で受ける
self.onerror = (message, _source, _lineno, _colno, error) => reportCrash(String(error?.message ?? message), String(error?.stack ?? ""))

self.onmessage = (e: MessageEvent<{ event: string; payload?: unknown }>) => {
    const { event, payload } = e.data
    if (event === "startAi") return startAi(payload as StartAiPayload)
    if (event !== "action") return
    if (!game) return post("errorMessage", "ゲームが開始されていません")
    const action = payload as GameAction
    const error = handleAction(game, "p1", action)
    if (error) post("errorMessage", error)
    else if (action.type !== "setOracleMode") publish() // 設定では盤面を配らない（server/src/index.ts と同じ）
}
