// smoke パート2053（#2186：pumpAi の例外対応）
//
// AI ループ（server/src/ai/runner.ts の pumpAi）は二重起動の印を付けたあと
// setTimeout の中で1手ずつ進める。手の決定・適用・配信（onStateChanged）の
// どれかで例外が起きると印が残り、次回の pumpAi も何もせず、その対戦の AI が
// 二度と動かなかった（人間側画面は「相手がカードを選択中…」のまま固まる）。
// 例外が起きたら印を外し、onGiveUp で知らせて AI を降参させること、
// 配信や知らせ先の中で例外が起きてももう一度落ちないことを確かめる。
import { assert, asyncPart, createGame, getCard, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { pumpAi } from "../../server/src/ai/runner"

const WEAK = "BS01-001" // ゴラドン（バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    const card = getCard(WEAK)
    assert(card.type === "spirit" && card.effects.length === 0, `${WEAK} ${card.name} は効果を持たないスピリット`)
}

// p1（AI）のメインステップで、召喚できる手札がある盤面
function game(seed: string): GameState {
    const s = createGame(seed, { p1: "AI", p2: "人間" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.interactiveTargets = true
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = [WEAK]
    s.players.p1.reserve = 5
    return s
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

async function main(): Promise<void> {
    console.log("=== 1. 配信（onStateChanged）が例外を投げたら、降参して知らせる ===")
    {
        const s = game("pumpai-throw-notify")
        const giveUps: string[] = []
        const stacks: string[] = []
        let notified = 0
        pumpAi(s, "p1", {
            isActive: () => true,
            delayMs: 0,
            onStateChanged: () => {
                notified++
                throw new Error("配信の例外")
            },
            onGiveUp: (message, stack) => {
                giveUps.push(message)
                stacks.push(stack ?? "")
            },
        })
        await wait(50)
        assert(stacks[0]!.includes("part2053"), "どこで落ちたか（スタック）も渡す（自動のバグ報告に載る）")
        assert(giveUps.length === 1 && (giveUps[0] ?? "").includes("配信の例外"), `onGiveUp で1回だけ知らせる（${giveUps.length}回）`)
        assert(s.winner === "p2", "AI が降参して対戦が終わる")
        assert(notified >= 1, "配信は試みられている")

        // 印が外れていること：勝敗を戻して呼び直すと、また AI が動く
        // （印が残っていると pumpAi が何もせず、配信も増えない）
        s.winner = null
        s.turnPlayer = "p1"
        s.phase = "main"
        s.players.p1.hand = [WEAK]
        s.players.p1.reserve = 5
        let notifiedAfter = 0
        pumpAi(s, "p1", {
            isActive: () => true,
            delayMs: 0,
            onStateChanged: () => {
                notifiedAfter++
            },
            onGiveUp: (message) => giveUps.push(message),
        })
        await wait(100)
        assert(notifiedAfter > 0, "呼び直すと AI がまた動く（二重起動の印が外れている）")
        assert(giveUps.length === 1, "正常に動くときは降参の知らせを出さない")
    }

    console.log("=== 2. 知らせ先（onGiveUp）と配信の両方が例外でも落ちない ===")
    {
        const s = game("pumpai-throw-both")
        let giveUpTried = 0
        pumpAi(s, "p1", {
            isActive: () => true,
            delayMs: 0,
            onStateChanged: () => {
                throw new Error("配信の例外")
            },
            onGiveUp: () => {
                giveUpTried++
                throw new Error("知らせ先の例外")
            },
        })
        await wait(50)
        assert(giveUpTried === 1, `onGiveUp は1回だけ試みる（${giveUpTried}回）`)
        assert(s.winner === "p2", "知らせ先が例外でも降参して対戦が終わる")

        // 呼び直しても二重に動かない（勝敗が付いているので何もしない）
        pumpAi(s, "p1", {
            isActive: () => true,
            delayMs: 0,
            onStateChanged: () => {
                throw new Error("配信の例外")
            },
            onGiveUp: () => {
                giveUpTried++
            },
        })
        await wait(50)
        assert(giveUpTried === 1, "呼び直しても降参の知らせを繰り返さない")
    }

    console.log("=== 3. 例外が無ければ今までどおり進む ===")
    {
        const s = game("pumpai-normal")
        const giveUps: string[] = []
        let notified = 0
        pumpAi(s, "p1", {
            isActive: () => true,
            delayMs: 0,
            onStateChanged: () => {
                notified++
            },
            onGiveUp: (message) => giveUps.push(message),
        })
        await wait(200)
        assert(notified > 0, "AI が手を打って配信する")
        assert(giveUps.length === 0, "降参の知らせは出ない")
        assert(s.winner === null, "対戦は終わっていない")
    }
}

asyncPart(main().then(() => {
    console.log("すべてのチェックに合格しました 🎉（part2053）")
}))
