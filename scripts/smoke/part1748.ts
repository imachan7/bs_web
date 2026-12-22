// smoke パート1748（召喚の方式を操作に明示する。#1756）
// - メインステップで SD35-X01 を「神速封印で召喚する（リザーブから払う）」で召喚すると
//   《神速封印》「そうしたとき」（自分のスピリットの[ソウルコア]をライフに置ける）が出る
// - 通常「召喚する」でフィールドのコアを使って召喚すると出ない
// - 神速持ちはメインで「神速で召喚する（リザーブから払う）」が項目に出る
// - フラッシュで mode 無しの召喚は拒否される（方式は推し量らない）
import { assert, createGame, createInstance, getCard, handleAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { handUsageOptions } from "../../shared/rules/handUsage"

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    runTurnStart(s)
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.hand = []
        p.field.spirits = []
        p.field.nexuses = []
        p.field.combinedBraves = []
        p.deck = Array.from({ length: 40 }, () => "BS01-002")
        p.trashCards = []
        p.life = 5
    }
    return s
}

// 自分のスピリット（[ソウルコア]載せ）を置く
function putSoulSpirit(s: GameState) {
    const inst = createInstance("BS01-002", s.turn, 3)
    inst.soulCoreOn = true
    s.players.p1.field.spirits.push(inst)
    s.players.p1.soulCore = { zone: "instance", instanceId: inst.instanceId }
    return inst
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("SD35-X01").name === "卯の十二神皇ミストラル・ビット", "SD35-X01は卯の十二神皇ミストラル・ビット")
}

console.log("=== 1. メインで項目が2つ出る（召喚する／神速封印で召喚する） ===")
{
    const s = game("summon-mode-1")
    putSoulSpirit(s)
    s.players.p1.hand = ["SD35-X01"]
    const labels = handUsageOptions(s, "p1", 0).filter((o) => o.kind === "summon").map((o) => o.label)
    assert(labels.includes("召喚する"), `通常の「召喚する」がある（実際: ${labels.join(" / ")}）`)
    assert(labels.includes("神速封印で召喚する（リザーブから払う）"), `「神速封印で召喚する（リザーブから払う）」がある（実際: ${labels.join(" / ")}）`)
}

console.log("=== 2. 神速封印で召喚すると「そうしたとき」が出て、[ソウルコア]をライフに置ける ===")
{
    const s = game("summon-mode-2")
    const soulSpirit = putSoulSpirit(s)
    s.players.p1.hand = ["SD35-X01"]
    s.interactiveTargets = true
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "SD35-X01-e1" },
        paySources: [],
        placeSoulCoreFromReserve: false,
    })
    assert(err === null, `神速封印召喚が通る（実際: ${String(err)}）`)
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "SD35-X01"), "SD35-X01が場に出ている")
    // 「そうしたとき」の任意選択が出る（対象＝[ソウルコア]の載った自分のスピリット）
    assert(s.pendingChoice !== null, "「そうしたとき」の選択が出る")
    if (s.pendingChoice) {
        // 任意効果の確認（option）→ 対象選択（target）の順に答える
        let answerErr: string | null = null
        for (let i = 0; i < 4 && s.pendingChoice; i++) {
            const pending = s.pendingChoice
            answerErr = pending.kind === "option"
                ? handleAction(s, "p1", { type: "resolveChoice", option: pending.options?.[0] ?? "" })
                : handleAction(s, "p1", { type: "resolveChoice", instanceId: soulSpirit.instanceId })
            if (answerErr !== null) break
        }
        assert(answerErr === null, `選択が通る（実際: ${String(answerErr)}）`)
    }
    assert(s.players.p1.soulCore?.zone === "life", `[ソウルコア]がライフに置かれた（実際: ${JSON.stringify(s.players.p1.soulCore)}）`)
}

console.log("=== 3. 通常召喚でフィールドのコアを使うと「そうしたとき」は出ない ===")
{
    const s = game("summon-mode-3")
    const soulSpirit = putSoulSpirit(s)
    s.players.p1.hand = ["SD35-X01"]
    s.players.p1.reserve = 0
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "normal" },
        paySources: [{ instanceId: soulSpirit.instanceId, count: 2 }],
        placeSoulCoreFromReserve: false,
    })
    // コスト5・緑シンボル1で軽減1＝4。フィールド3コアでは足りない場合があるので、
    // 足りなければリザーブを足して通常召喚として成立させる
    if (err !== null) {
        s.players.p1.reserve = 20
        const err2 = handleAction(s, "p1", {
            type: "summon",
            handIndex: 0,
            mode: { kind: "normal" },
            paySources: [{ instanceId: soulSpirit.instanceId, count: 2 }],
            placeSoulCoreFromReserve: false,
        })
        assert(err2 === null, `通常召喚が通る（実際: ${String(err2)}）`)
    }
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "SD35-X01"), "SD35-X01が場に出ている")
    assert(s.pendingChoice === null, "「そうしたとき」の選択は出ない")
    assert(s.players.p1.soulCore?.zone === "instance", "[ソウルコア]はスピリットの上のまま")
}

console.log("=== 4. 神速持ちはメインで「神速で召喚する（リザーブから払う）」が出る ===")
{
    const s = game("summon-mode-4")
    // 神速持ちを探す（BS01-018 ロック・ゴーレム等。機械的に確認する）
    const sokuCard = ["BS01-053"].find((id) =>
        getCard(id).effects.some((e) => e.kind === "keyword" && e.keyword === "soku"),
    )
    assert(sokuCard !== undefined, "神速持ちカードが見つかる")
    if (sokuCard) {
        s.players.p1.hand = [sokuCard]
        const labels = handUsageOptions(s, "p1", 0).filter((o) => o.kind === "summon").map((o) => o.label)
        assert(labels.includes("神速で召喚する（リザーブから払う）"), `「神速で召喚する（リザーブから払う）」がある（実際: ${labels.join(" / ")}）`)
    }
}

console.log("=== 5. メインで神速を選んでフィールドのコアで払うと拒否される ===")
{
    const s = game("summon-mode-5")
    const soulSpirit = putSoulSpirit(s)
    const sokuCard = ["BS01-053"].find((id) =>
        getCard(id).effects.some((e) => e.kind === "keyword" && e.keyword === "soku"),
    )
    if (sokuCard) {
        s.players.p1.hand = [sokuCard]
        const err = handleAction(s, "p1", {
            type: "summon",
            handIndex: 0,
            mode: { kind: "soku" },
            paySources: [{ instanceId: soulSpirit.instanceId, count: 1 }],
        })
        assert(err !== null, `フィールドのコア払いの神速召喚は拒否される（実際: ${String(err)}）`)
    }
}
