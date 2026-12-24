// smoke パート1389：ソウルコアを動かして自身が消滅しても、その効果は発揮できる
// （公式ルールマニュアル（エターナル）Ver.17.0「ソウルコアの扱い」、2026-04-11 適用。Q952・Q983・Q993）
import { act, assert, assertSoulCoreConsistent, createGame, createInstance, enableSoulCore, refreshLevelAsOverrides, runTurnStart, viewFor } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { scoreSmartChoice } from "../../server/src/ai/choiceEval"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const VANILLA = "BS01-002"
const SHURIKABUTO = "BS31-031" // Lv1 アタック時：自身のソウルコアをリザーブに置くことで、デッキの上から1枚オープンし、忍風なら召喚
const SOUL_DRAGON = "BS31-X01" // 【連刃】（後半が自身のアタックにだけ掛かる）

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as PlayerId[]) s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number, soul = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    if (soul) moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
    refreshLevelAsOverrides(s)
    return inst
}
const answer = (s: GameState, option: string): void => {
    assert(s.pendingChoice?.options?.includes(option) === true, `「${option}」を選べる（${s.pendingChoice?.prompt ?? "選択待ちなし"}）`)
    assert(act(s, "p1", { type: "resolveChoice", option }) === null, `「${option}」を選ぶ`)
}

console.log("=== ソウルコア1個だけのスピリットが、消滅しながら効果を発揮する ===")
{
    const s = game("1389a")
    const me = put(s, "p1", SHURIKABUTO, 0, true)
    put(s, "p2", VANILLA, 1)
    const life = s.players.p2.life
    const deck = s.players.p1.deck.length
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックする")
    const fire = { type: "resolveChoice", option: "発動する" } as const
    assert(scoreSmartChoice(viewFor(s, { kind: "player", pid: "p1" }), "p1", fire) < scoreSmartChoice(viewFor(s, { kind: "player", pid: "p1" }), "p1", { type: "resolveChoice" }), "CPU は消滅する払い方を選ばない")
    answer(s, "発動する")
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはリザーブへ")
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.trashCards.includes(SHURIKABUTO), "自身は消滅してトラッシュへ")
    assert(s.log.some((l) => JSON.stringify(l).includes("を公開した")), "消滅した後もオープンまで行う")
    assert(s.players.p1.deck.length === deck, "忍風でないカードはデッキの下に戻る")
    assert(act(s, "p2", { type: "pass" }) === null && act(s, "p1", { type: "pass" }) === null, "お互いにパスする")
    assert(!s.battle && s.players.p2.life === life, "アタックしたスピリットがいないのでバトルは終わり、ライフは減らない")
    assert(assertSoulCoreConsistent(s) === null, "ソウルコアの位置が壊れていない")
}

console.log("=== 後半が自身にだけ掛かる効果は、消滅する払い方では発揮できない ===")
{
    const s = game("1389b")
    const me = put(s, "p1", SOUL_DRAGON, 0, true)
    put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックする")
    assert(!s.pendingChoice && s.players.p1.field.spirits.length === 1 && s.players.p1.soulCore?.zone === "instance", "確認は出ず、ソウルコアは動かない")
    const s2 = game("1389c")
    const me2 = put(s2, "p1", SOUL_DRAGON, 1, true)
    put(s2, "p2", VANILLA, 1)
    assert(act(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "普通のコアも載せてアタックする")
    answer(s2, "発動する")
    assert(s2.players.p1.field.spirits.length === 1 && s2.players.p1.soulCore?.zone === "trash", "消滅しないなら【連刃】を発揮できる")
}

console.log("すべてのチェックに合格しました 🎉（part1389）")
