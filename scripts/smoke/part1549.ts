// smoke パート1549（#1489：効果でコストを払って召喚するとき、置くコアの待ちでコストに[ソウルコア]を使ったことが『召喚時』の条件に届く）
import { assert, createGame, enableSoulCore, getCard, handleAction, placeBurst, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const MIO = "BS34-CP05" // 月下の起導士ミオ（黄・スピリット・コスト5・起導：黄）
const SPARK = "BS32-080" // 妖雷スパーク（黄・マジック・Sバースト）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MIO).name === "月下の起導士ミオ" && getCard(MIO).cost === 5, "MIOはコスト5の月下の起導士ミオ")
    assert(getCard(SPARK).name === "妖雷スパーク", "SPARKは妖雷スパーク")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, soul: boolean): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.reserve = 7
    if (soul) enableSoulCore(s)
    placeBurst(s, "p1", SPARK)
    s.players.p1.hand = [MIO]
    resolveAction(s, "p1", null, { type: "summon", from: "hand", payCost: true })
    return s
}

const burstFired = (s: GameState): boolean => s.log.some((l) => (typeof l === "string" ? l : (l as { text: string }).text).includes("バースト（妖雷スパーク）を発動した"))

function summonPaying(seed: string, soul: boolean): GameState {
    const s = game(seed, soul)
    const pc = s.pendingChoice
    assert(pc?.effectCostPay?.sourceCardId === MIO, `置くコアと支払いを聞いた（${pc?.kind ?? "なし"}）`)
    handleAction(s, "p1", { type: "resolveChoice", option: pc?.options?.[0] ?? "", ...(soul ? { paySoulCoreFromReserve: true } : {}) })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MIO), "ミオを召喚した")
    return s
}

console.log("=== 1. 効果の支払いでコストに[ソウルコア]を使えば、起導で黄のSバーストが発動する ===")
{
    const s = summonPaying("p1549-soul", true)
    assert(burstFired(s), "起導で妖雷スパークがバーストとして発動した")
}

console.log("=== 2. [ソウルコア]を使わなければ発動しない ===")
{
    const s = summonPaying("p1549-nosoul", false)
    assert(!burstFired(s) && s.players.p1.burstSet === true, "バーストは発動せず伏せたまま")
}

console.log("すべてのチェックに合格しました 🎉（part1549）")
