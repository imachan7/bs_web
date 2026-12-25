// smoke パート1989（#2076：moveCards の手札破棄で捨てたカードの無償召喚確認）
// SD02-017 ストロングドロー（moveCards hand→trash）で BS36-056 癸の爆獣グリズクラッシュを
// 捨てても召喚確認が出なかった。discard 経路（part1633）と同じく1枚ずつ確認する（Q5928）
import { assert, createGame, getCard, handleAction, resolveAction } from "./helpers"
import type { GameState } from "./helpers"

function makeState(interactive = true): GameState {
    const s = createGame("smoke1989", { p1: "p1", p2: "p2" }, { p1: {}, p2: {} })
    s.interactiveTargets = interactive
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.tegamoto = []
    s.players.p2.tegamoto = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 10 }, () => "BS01-001")
    s.players.p2.deck = Array.from({ length: 10 }, () => "BS01-001")
    s.turn = 2
    s.turnPlayer = "p1"
    s.phase = "main"
    return s
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("SD02-017").name === "ストロングドロー" && getCard("SD02-017").type === "magic", "SD02-017 はストロングドロー")
    assert(getCard("BS36-056").name === "癸の爆獣グリズクラッシュ" && getCard("BS36-056").type === "spirit", "BS36-056 は癸の爆獣グリズクラッシュ")
    assert(getCard("BS09-025").name === "忍者サルトベ" && getCard("BS09-025").type === "spirit", "BS09-025 は忍者サルトベ")
}

console.log("=== 1. ストロングドローで1枚目にグリズクラッシュを捨てる（対話・報告の場面） ===")
{
    const s = makeState(true)
    // 報告の場面：使用後リザーブ通常コア1＋ソウルコア1（コスト3を通常コアで払う）
    s.players.p1.reserve = 4
    s.players.p1.hand = ["SD02-017", "BS36-056", "BS01-001"]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, `ストロングドロー使用成功 (err=${err})`)
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "破棄する1枚目の選択が出る")
    // 3枚ドロー後の手札は [BS36-056, BS01-001, BS01-001, BS01-001, BS01-001]
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s.pendingChoice?.trashFreeSummon?.cardId === "BS36-056", "2枚目の破棄選択より先にグリズクラッシュの召喚確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" })
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.[0]) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] })
    }
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "召喚確認のあとに2枚目の破棄選択へ進む（途中再開）")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s.pendingChoice === null, "選択待ちが解消された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS36-056"), "グリズクラッシュが無償召喚された")
    assert(!s.players.p1.trashCards.includes("BS36-056"), "グリズクラッシュはトラッシュに残らない")
}

console.log("=== 2. 召喚確認を断るとトラッシュに残り、2枚目の破棄へ進む ===")
{
    const s = makeState(true)
    s.players.p1.hand = ["BS36-056", "BS01-001", "BS01-001"]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "trash", count: 2 }, undefined, ["blue"], "magic")
    assert(s.pendingChoice?.kind === "card", "破棄する1枚目の選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s.pendingChoice?.trashFreeSummon?.cardId === "BS36-056", "グリズクラッシュの召喚確認が出る")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "断ったあとに2枚目の破棄選択へ進む")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s.pendingChoice === null, "選択待ちが解消された")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === "BS36-056"), "断ったので召喚されない")
    assert(s.players.p1.trashCards.includes("BS36-056"), "グリズクラッシュはトラッシュに残る")
}

console.log("=== 3. 相手側の moveCards 破棄でも確認が出る（BS09-025・相手スピリットの効果） ===")
{
    const s = makeState(true)
    s.players.p1.hand = ["BS09-025", "BS01-001"]
    resolveAction(s, "p2", null, { type: "moveCards", from: "hand", dest: "trash", count: 1, side: "opponent" }, undefined, ["green"], "spirit")
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p2", "破棄するカードの選択は発生源側に出る")
    handleAction(s, "p2", { type: "resolveChoice", cardIndex: 0 })
    assert(s.pendingChoice?.trashFreeSummon?.cardId === "BS09-025" && s.pendingChoice.pid === "p1", "破棄された側にサルトベの召喚確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" })
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.[0]) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] })
    }
    assert(s.pendingChoice === null, "選択待ちが解消された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS09-025"), "サルトベが無償召喚された")
}

console.log("=== 4. 手元（tegamoto）から破棄した分は発揮しない ===")
{
    const s = makeState(true)
    s.players.p1.hand = []
    s.players.p1.tegamoto = ["BS36-056"]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", alsoFrom: "tegamoto", dest: "trash", count: 1 }, undefined, ["blue"], "magic")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.[0] !== undefined, "手札/手元の合算候補の選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice === null, "手元からの破棄では召喚確認が出ない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === "BS36-056"), "手元から破棄されたグリズクラッシュは召喚されない")
    assert(s.players.p1.trashCards.includes("BS36-056"), "そのままトラッシュに置かれる")
}

console.log("=== 5. 非対話でも召喚される ===")
{
    const s = makeState(false)
    s.players.p1.hand = ["BS36-056"]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "trash", count: 1 }, undefined, ["blue"], "magic")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS36-056"), "非対話でもグリズクラッシュが無償召喚される")
    assert(!s.players.p1.trashCards.includes("BS36-056"), "トラッシュに残らない")
}
