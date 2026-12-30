// smoke パート2286（#2530：フラッシュ召喚のラベルを効果文の見出し拾いからエントリの keyword へ）
import { assert, createGame, getCard, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { flashSummonLabel, summonModesFor } from "../../shared/rules/summonModes"

const RAKTA = "BS49-X02" // 時空の破壊魔龍ラクタ・ヴィージャ（スピリット・コスト4）
const GEIL = "BS39-X03" // 超・十二神皇ゲイル・フェニックスZ（スピリット・コスト7・【雷神速】）
const MISTRAL = "SD35-X01" // 卯の十二神皇ミストラル・ビット（スピリット・コスト5・《神速封印》）
const KYRIOS = "SD53-001" // ガンダムキュリオス（スピリット・コスト3・【武力介入】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RAKTA).name === "時空の破壊魔龍ラクタ・ヴィージャ" && getCard(RAKTA).type === "spirit" && getCard(RAKTA).cost === 4, "BS49-X02")
    assert(getCard(GEIL).name === "超・十二神皇ゲイル・フェニックスZ" && getCard(GEIL).cost === 7, "BS39-X03")
    assert(getCard(MISTRAL).name === "卯の十二神皇ミストラル・ビット" && getCard(MISTRAL).cost === 5, "SD35-X01")
    assert(getCard(KYRIOS).name === "ガンダムキュリオス" && getCard(KYRIOS).cost === 3, "SD53-001")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. BS49-X02 は手札・裏向き手元の両経路とも「フラッシュで召喚する」 ===")
{
    const s = game("2530-rakta-label")
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.isFlashTiming = true
    s.players.p2.hand = [RAKTA, VANILLA]
    const handModes = summonModesFor(s, "p2", RAKTA, "hand")
    assert(handModes.length === 1 && handModes[0]!.label === "フラッシュで召喚する", `手札経路のラベル（実=${handModes.map((m) => m.label).join("/")}）`)
    const tegamotoModes = summonModesFor(s, "p2", RAKTA, "tegamotoFaceDown")
    assert(tegamotoModes.length === 1 && tegamotoModes[0]!.label === "フラッシュで召喚する", `裏向き手元経路のラベル（実=${tegamotoModes.map((m) => m.label).join("/")}）`)
}

console.log("=== 2. keyword を持つエントリはその名前で出す ===")
{
    const s = game("2530-keyword-label")
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.isFlashTiming = true
    // BS39-X03【雷神速】は封印時（自分のライフに[ソウルコア]）が条件
    s.players.p2.soulCore = { zone: "life" }
    const geilModes = summonModesFor(s, "p2", GEIL, "hand")
    assert(geilModes.some((m) => m.label === "雷神速で召喚する"), `BS39-X03 は「雷神速で召喚する」（実=${geilModes.map((m) => m.label).join("/")}）`)
    const kyriosModes = summonModesFor(s, "p2", KYRIOS, "hand")
    assert(kyriosModes.some((m) => m.label === "武力介入で召喚する"), `SD53-001 は「武力介入で召喚する」（実=${kyriosModes.map((m) => m.label).join("/")}）`)
}

console.log("=== 3. メインステップのリザーブ限定経路も同じラベル（《神速封印》） ===")
{
    const s = game("2530-main-reserve-label")
    s.turnPlayer = "p1"
    s.phase = "main"
    s.isFlashTiming = false
    const modes = summonModesFor(s, "p1", MISTRAL, "hand")
    assert(
        modes.some((m) => m.mode.kind === "flashSummon" && m.label === "神速封印で召喚する（リザーブから払う）"),
        `SD35-X01 は「神速封印で召喚する（リザーブから払う）」（実=${modes.map((m) => m.label).join("/")}）`,
    )
}

console.log("=== 4. flashSummonFromHand 全エントリのラベルが「神速で召喚する」にならない ===")
{
    let count = 0
    for (const c of CARD_DB.values()) {
        for (const e of c.effects) {
            if (e.kind !== "flashSummonFromHand") continue
            count += 1
            const label = flashSummonLabel(e)
            assert(label !== "神速で召喚する", `${e.id} のラベルが「神速で召喚する」にならない（実=${label}）`)
            assert(
                e.keyword !== undefined || label === "フラッシュで召喚する",
                `${e.id} は keyword が無ければ汎用ラベル（実=${label}）`,
            )
        }
    }
    assert(count >= 29, `flashSummonFromHand は29エントリ以上ある（実=${count}）`)
}
