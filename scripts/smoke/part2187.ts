// smoke パート2187（#2399 リザーブが -1 になる。数値だけ引いて[ソウルコア]のポインタを残す経路と、不変条件の最後の網）
import { assert, createGame, handleAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { payCoresFromFieldOrReserveToTrash } from "../../server/src/logic/actions/cores"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const VANILLA = "BS01-002"

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

console.log("=== 1. リザーブが[ソウルコア]1個だけのとき、フィールド/リザーブから1個払うとポインタごとトラッシュへ ===")
{
    const s = game("soul-only-reserve")
    const p = s.players.p1
    p.reserve = 1
    p.trashCores = 0
    p.soulCore = { zone: "reserve" }
    const paid = payCoresFromFieldOrReserveToTrash(s, "p1", 1)
    assert(paid === 1 && p.reserve === 0 && p.trashCores === 1, "1個払えてリザーブ0・トラッシュ1")
    assert((p.soulCore?.zone as string) === "trash", "[ソウルコア]のポインタもトラッシュ（残ると後の移動でリザーブが-1になる）")
    // その後の移動でも負にならない
    moveSoulCore(p, { zone: "reserve" })
    assert(p.reserve === 1 && p.trashCores === 0, "戻しても数値が合う")
}

console.log("=== 2. 通常コアがあるときは通常コアを先に払い、[ソウルコア]は残る ===")
{
    const s = game("normal-first")
    const p = s.players.p1
    p.reserve = 2
    p.trashCores = 0
    p.soulCore = { zone: "reserve" }
    const paid = payCoresFromFieldOrReserveToTrash(s, "p1", 1)
    assert(paid === 1 && p.reserve === 1 && p.trashCores === 1, "通常コア1個を払う")
    assert((p.soulCore?.zone as string) === "reserve", "[ソウルコア]はリザーブに残る")
}

console.log("=== 3. 不変条件: リザーブが負の状態で操作すると0に戻り、ログに残る ===")
{
    const s = game("clamp")
    s.players.p1.reserve = -1
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.trashCores = 1
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.players.p1.reserve === 0, "リザーブは0に戻る（支払いが-1から始まらない）")
    assert(s.log.some((l) => l.includes("不具合の記録")), "どの操作で割ったかログに残る")
}
