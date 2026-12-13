// smoke パート1387（BS31 最後の単位：createGame の soulCore オプション・トラッシュ行き持ち主確認・ソウルコア有効 AI 自己対戦）
import {
    assert,
    assertSoulCoreConsistent,
    createGame,
    createInstance,
    enableSoulCore,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { createGame as engineCreateGame } from "../../server/src/logic/GameState"
import { moveSoulCore, soulCoreInReserve, soulCoreInTrash, soulCoreOnInstance } from "../../server/src/logic/soulCore"
import { pumpAiSync } from "../../server/src/ai/runner"
import type { DeckSpec } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス

function checkSoul(s: GameState, label: string): void {
    const problem = assertSoulCoreConsistent(s)
    assert(problem === null, `不変条件（${label}）: ${problem ?? "健全"}`)
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        for (const inst of [...p.field.spirits, ...p.field.ultimates, ...p.field.nexuses, ...p.field.combinedBraves]) {
            const on = soulCoreOnInstance(p, inst.instanceId)
            assert((inst.soulCoreOn === true) === on, `写しとポインタが一致（${label} ${pid} ${inst.cardId}）`)
        }
    }
}

console.log("=== 1. engineCreateGame の soulCore オプション ===")
{
    const off = engineCreateGame("sc-opt-off", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    assert(off.players.p1.reserve === 4 && off.players.p2.reserve === 4, "未指定: 初期リザーブは4")
    assert(off.players.p1.soulCore === null && off.players.p2.soulCore === null, "未指定: ソウルコアは既定で無効(null)")
    checkSoul(off, "未指定")

    const offExplicit = engineCreateGame("sc-opt-false", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" }, "p1", { soulCore: false })
    assert(offExplicit.players.p1.soulCore === null && offExplicit.players.p2.soulCore === null, "soulCore:false: ソウルコアは無効(null)")
    checkSoul(offExplicit, "soulCore:false")

    const on = engineCreateGame("sc-opt-true", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" }, "p1", { soulCore: true })
    assert(on.players.p1.reserve === 4 && on.players.p2.reserve === 4, "soulCore:true: リザーブ総数は4のまま（通常3＋ソウル1）")
    assert(soulCoreInReserve(on.players.p1) && soulCoreInReserve(on.players.p2), "soulCore:true: 両者のソウルコアがリザーブにある")
    checkSoul(on, "soulCore:true")
}

console.log("=== 2. 相手効果でトラッシュへコアが動くときに持ち主へ聞く（含める／残す） ===")
for (const include of [false, true]) {
    const s = createGame(include ? "sc-trash-include" : "sc-trash-keep", { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.interactiveTargets = true
    const carrier = createInstance(VANILLA, s.turn, 2)
    s.players.p2.field.spirits.push(carrier)
    refreshLevelAsOverrides(s)
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: carrier.instanceId }) // 合計3（通常2＋ソウル1）
    const trashBefore = s.players.p2.trashCores

    resolveAction(s, "p1", null, { type: "removeCores", side: "opponent", count: 2, to: "trash" })
    const pending = s.pendingChoice
    assert(
        pending !== null && pending.pid === "p2" && (pending.options ?? []).some((o) => o.includes("[ソウルコア]")),
        `トラッシュ行きでも持ち主(p2)に含めるか聞く（include=${include}）`,
    )
    const option = (pending!.options ?? []).find((o) => o.includes(include ? "含める" : "残す"))!
    assert(handleAction(s, "p2", { type: "resolveChoice", option }) === null, `持ち主が答える（${option}）`)
    assert(carrier.cores === 1, "2個トラッシュへ送られて残り1")
    assert(s.players.p2.trashCores === trashBefore + 2, "トラッシュのコアが2個増える")
    if (include) {
        assert(soulCoreInTrash(s.players.p2), "含める: ソウルコアはトラッシュへ")
    } else {
        assert(soulCoreOnInstance(s.players.p2, carrier.instanceId), "残す: ソウルコアはスピリット上に残る")
    }
    checkSoul(s, `トラッシュ持ち主確認(include=${include})`)
}

console.log("=== 3. ソウルコア有効（soulCore:true）での AI 自己対戦（毎手 assertSoulCoreConsistent） ===")
{
    const bs31RedDeck: DeckSpec = {
        "BS31-001": 3,
        "BS31-002": 3,
        "BS31-003": 3,
        "BS31-004": 3,
        "BS31-005": 3,
        "BS31-006": 3,
        "BS31-007": 3,
        "BS31-008": 3,
        "BS31-009": 3,
        "BS31-010": 3,
        "BS31-011": 3,
        "BS31-012": 3,
        "BS01-002": 3,
        "BS01-117": 1,
    }
    const bs31BlueDeck: DeckSpec = {
        "BS31-061": 3,
        "BS31-062": 3,
        "BS31-063": 3,
        "BS31-064": 3,
        "BS31-065": 3,
        "BS31-066": 3,
        "BS31-067": 3,
        "BS31-068": 3,
        "BS31-013": 3,
        "BS31-014": 3,
        "BS31-015": 3,
        "BS01-002": 3,
        "BS01-008": 3,
        "BS01-117": 1,
    }

    const matchups: { label: string; p1: DeckSpec; p2: DeckSpec }[] = [
        { label: "赤vs紫", p1: "red", p2: "purple" },
        { label: "青vs緑", p1: "blue", p2: "green" },
        { label: "白vs黄", p1: "white", p2: "yellow" },
        { label: "BS31赤vsBS31青", p1: bs31RedDeck, p2: bs31BlueDeck },
    ]

    for (const m of matchups) {
        const s = engineCreateGame(`ai-soulcore-${m.label}`, { p1: "AI1", p2: "AI2" }, { p1: m.p1, p2: m.p2 }, "p1", { soulCore: true })
        s.interactiveTargets = true
        runTurnStart(s)
        checkSoul(s, `${m.label}:開始`)

        let total = 0
        let stalled = false
        while (!s.winner && total < 6000) {
            let actedThisRound = 0
            for (const pid of ["p1", "p2"] as PlayerId[]) {
                if (s.winner) break
                const n = pumpAiSync(s, pid, 1)
                if (n > 0) {
                    actedThisRound += n
                    total += n
                    const problem = assertSoulCoreConsistent(s)
                    if (problem !== null) {
                        assert(false, `毎手不変条件（${m.label} ${total}手目）: ${problem}`)
                    }
                }
            }
            if (actedThisRound === 0) {
                stalled = true
                break
            }
        }
        assert(!stalled, `AI自己対戦(${m.label})が詰まらず進む（${total}手・ターン${s.turn}）`)
        assert(s.winner !== null, `AI自己対戦(${m.label})が決着する（勝者: ${s.winner ?? "なし"}・${total}手）`)
        checkSoul(s, `${m.label}:終了`)
    }
}

summary()
