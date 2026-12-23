// smoke パート1885（#1950：対象を選んだ後のログに、効果を持つカードと違う名前が出る）
// 「自分が《封印》したとき」の誘発（BS38-039）で対象候補が2体あって選ぶと、
// 選択待ちからの再開で発生源のカードが運ばれず、ログ頭の名前が
// 誘発のきっかけ（封印した BS35-X04）になっていた。候補1体では正しかった。
import {
    assert,
    createGame,
    createInstance,
    fireFieldEventTriggers,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SHEEP = "BS35-X04" // 未の十二神皇グロリアス・シープ（封印する側＝きっかけ）
const JUGGLER = "BS38-039" // 壬の道化ジャグリンガリアン（「自分が《封印》したとき」相手1体を手札に戻す）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHEEP).name === "未の十二神皇グロリアス・シープ", "SHEEPはグロリアス・シープ")
    assert(getCard(JUGGLER).name === "壬の道化ジャグリンガリアン", "JUGGLERはジャグリンガリアン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 候補2体から選ぶと、ログ頭は効果を持つカードの名前 ===")
{
    const s = game("case1")
    const sheep = put(s, "p1", SHEEP, 1)
    put(s, "p1", JUGGLER, 1)
    const a = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    fireFieldEventTriggers(s, "p1", "ownKeywordActivated", { pid: "p1", inst: sheep }, undefined, undefined, undefined, {
        keyword: "fuuin",
    })
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.length === 2, "対象候補2体の選択待ちになる")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: a.instanceId })
    assert(s.players.p2.hand.includes(VANILLA), "選んだ相手スピリットが手札に戻る")
    assert(
        s.log.some((l) => l === "壬の道化ジャグリンガリアン：ユウキのロクケラトプスは手札に戻った。"),
        "ログ頭はジャグリンガリアン（効果を持つカード）",
    )
    assert(
        !s.log.some((l) => l.startsWith("未の十二神皇グロリアス・シープ：ユウキの")),
        "ログ頭にシープ（きっかけ）が出ない",
    )
}

console.log("=== 2. 候補1体では従来どおり効果を持つカードの名前 ===")
{
    const s = game("case2")
    const sheep = put(s, "p1", SHEEP, 1)
    put(s, "p1", JUGGLER, 1)
    put(s, "p2", VANILLA, 1)
    fireFieldEventTriggers(s, "p1", "ownKeywordActivated", { pid: "p1", inst: sheep }, undefined, undefined, undefined, {
        keyword: "fuuin",
    })
    assert(s.pendingChoice === null, "候補1体では選択待ちにならない")
    assert(
        s.log.some((l) => l === "壬の道化ジャグリンガリアン：ユウキのロクケラトプスは手札に戻った。"),
        "ログ頭はジャグリンガリアン",
    )
}

console.log("すべてのチェックに合格しました 🎉（part1885）")
