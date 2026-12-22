// smoke パート1544（#1469：BS26-008 皇帝龍カイゼルドラゴン「ブレイヴカードを好きなだけ手札に加える」。
// 公開ゾーン count:"all"＋upTo は行き先が手札でも1枚ずつ選べ、0枚も選べる。候補1枚でも聞く）
import {
    act,
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const KAIZEL = "BS26-008" // 皇帝龍カイゼルドラゴン（赤・スピリット・コスト8）
const BRAVE = "SD31-012" // テッポウナナフシ（ブレイヴ・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KAIZEL).name === "皇帝龍カイゼルドラゴン" && getCard(KAIZEL).type === "spirit" && getCard(KAIZEL).cost === 8, "KAIZELはコスト8のスピリット")
    assert(getCard(BRAVE).name === "テッポウナナフシ" && getCard(BRAVE).type === "brave", "BRAVEはブレイヴ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "VANILLAはスピリット")
}

// カイゼルドラゴンの召喚時効果を発揮させ、デッキ上6枚を固定した盤面。
// 発動確認（任意効果）には答えた状態で返す
function game(seed: string, top: string[], interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    const kaizel = createInstance(KAIZEL, s.turn, 1)
    s.players.p1.field.spirits.push(kaizel)
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p1.deck = [...top, ...Array.from({ length: 40 - top.length }, () => VANILLA)]
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    refreshLevelAsOverrides(s)
    fireSummonTrigger(s, "p1", kaizel)
    if (s.pendingChoice?.kind === "option") {
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options?.[0]! })
    }
    return s
}

// 残りをデッキ上に戻す順番などの後続の選択をすべて先頭で答えて進める
function drain(s: GameState): void {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.orderPick) act(s, "p1", { type: "resolveChoice", order: pc.orderPick.keys })
        else if (pc.kind === "option") act(s, "p1", { type: "resolveChoice", option: pc.options?.[0]! })
        else if (pc.kind === "card" && (pc.cardIndices?.length ?? 0) > 0) act(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        else act(s, "p1", { type: "resolveChoice" })
    }
}

const handBraves = (s: GameState): number => s.players.p1.hand.filter((id) => id === BRAVE).length

console.log("=== 1. 選べる場面：ブレイヴ2枚中1枚だけ手札に加える ===")
{
    const s = game("pick-one", [BRAVE, BRAVE, VANILLA, VANILLA, VANILLA, VANILLA])
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.optional === true, "手札に加えるカードの選択が出て、選ばずに終えられる")
    assert((s.pendingChoice?.prompt ?? "").includes("手札に加える"), "文言は手札行きのもの")
    assert((s.pendingChoice?.cardIndices?.length ?? 0) === 2, "候補はブレイヴ2枚")
    act(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice?.cardIndices?.[0]! })
    assert(s.pendingChoice?.kind === "card" && (s.pendingChoice.cardIndices?.length ?? 0) === 1, "残りのブレイヴ1枚の選択が続く")
    act(s, "p1", { type: "resolveChoice" }) // 選ばずに終える
    drain(s)
    assert(handBraves(s) === 1 && s.players.p1.hand.length === 1, "選んだ1枚だけ手札に入る")
    assert(s.players.p1.deck.length === 39 && s.players.p1.deck.slice(0, 5).includes(BRAVE), "選ばなかったブレイヴを含む5枚がデッキの上に戻る")
}

console.log("=== 2. 選ばない場面：最初から選ばずに終えると0枚 ===")
{
    const s = game("pick-none", [BRAVE, BRAVE, VANILLA, VANILLA, VANILLA, VANILLA])
    assert(s.pendingChoice?.kind === "card", "カード選択が出る")
    act(s, "p1", { type: "resolveChoice" })
    drain(s)
    assert(s.players.p1.hand.length === 0, "手札は増えない")
    assert(s.players.p1.deck.length === 40 && s.players.p1.deck.slice(0, 6).filter((id) => id === BRAVE).length === 2, "6枚全部がデッキの上に戻る")
}

console.log("=== 3. 候補1枚でも聞く（加える／加えない両方） ===")
{
    const s = game("one-take", [BRAVE, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA])
    assert(s.pendingChoice?.kind === "card" && (s.pendingChoice.cardIndices?.length ?? 0) === 1, "候補1枚でも選択が出る")
    act(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice?.cardIndices?.[0]! })
    drain(s)
    assert(handBraves(s) === 1 && s.players.p1.deck.length === 39, "選べば手札に入る")

    const s2 = game("one-skip", [BRAVE, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA])
    assert(s2.pendingChoice?.kind === "card", "候補1枚でも選択が出る（加えない側）")
    act(s2, "p1", { type: "resolveChoice" })
    drain(s2)
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.deck.length === 40, "選ばなければ手札に入らずデッキの上に戻る")
}

console.log("=== 4. 候補0枚：選択は出ない ===")
{
    const s = game("zero", [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA])
    assert(!(s.pendingChoice?.prompt ?? "").includes("手札に加える"), "ブレイヴが無ければ手札の選択は出ない")
    drain(s)
    assert(s.players.p1.hand.length === 0 && s.players.p1.deck.length === 40, "6枚全部がデッキの上に戻る")
}

console.log("=== 5. 非対話：候補全部が手札に入る従来挙動 ===")
{
    const s = game("auto", [BRAVE, BRAVE, VANILLA, VANILLA, VANILLA, VANILLA], false)
    assert(handBraves(s) === 2, "非対話ではブレイヴ2枚とも手札に入る")
    assert(s.players.p1.deck.length === 38, "残り4枚はデッキの上に戻る")
}

console.log("すべてのチェックに合格しました 🎉（part1544）")
