// smoke パート2309（超煌臨編の残り：BS50-060・BS50-026。docs/design/REST_PARTS_gw5.md の G50-16・F50-2 残り）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart, viewFor } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"

const FLOWER = "BS50-060" // 神華の妖精騎士ゼフィランサス
const VANILLA = "BS01-002" // ロクケラトプス
const MUSIC = "BS36-042" // 美食の妖精サンデー（楽族）
const MAGIC = "SD06-013" // 双翼乱舞
const EXCLUDER = "BSC32-034" // 敗者必滅（消滅/破壊されたスピリットはゲームから除外）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FLOWER).name === "神華の妖精騎士ゼフィランサス", "対象カード")
    assert(getCard(MUSIC).family.includes("楽族") && !getCard(VANILLA).family.includes("楽族"), "楽族と非楽族")
    assert(getCard(MAGIC).type === "magic", "マジック")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function answer(s: GameState, choose: "yes" | "no" | string): boolean {
    const pc = s.pendingChoice
    if (!pc) return false
    const err = handleAction(s, pc.pid, choose === "no" ? { type: "resolveChoice" }
        : pc.kind === "option" ? { type: "resolveChoice", option: choose === "yes" ? pc.options![0]! : choose }
        : pc.kind === "card" ? { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }
        : { type: "resolveChoice", instanceId: choose === "yes" ? pc.candidates[0]! : choose })
    if (err !== null) console.log("❌ 回答が拒否された:", err, pc.prompt)
    return err === null
}
function answerAll(s: GameState): string[] {
    const prompts: string[] = []
    while (s.pendingChoice && prompts.length < 12) {
        prompts.push(s.pendingChoice.prompt)
        if (!answer(s, "yes")) break
    }
    return prompts
}
const onField = (s: GameState, pid: PlayerId, id: string) => s.players[pid].field.spirits.find((x) => x.instanceId === id)

const REMOVALS: [string, EffectAction, (s: GameState) => string[]][] = [
    ["破壊", { type: "destroy", count: 1 }, (s) => s.players.p1.trashCards],
    ["手札戻し", { type: "return", to: "hand", count: 1 }, (s) => s.players.p1.hand],
    ["デッキ戻し", { type: "return", to: "deckBottom", count: 1 }, (s) => s.players.p1.deck.slice(-1)],
    ["除外", { type: "destroy", count: 1 }, (s) => s.players.p1.excludedCards], // 破壊したカードを除外に置き換える相手の【敗者必滅】
]

console.log("=== 060-2: 相手の効果で離れるとき（Lv2） ===")
for (const [name, removal, dest] of REMOVALS) {
    for (const top of [MUSIC, VANILLA]) {
        const s = game(`2309-${name}-${top}`)
        const me = put(s, "p1", FLOWER, 2)
        const opp = put(s, "p2", VANILLA, 1)
        s.players.p1.deck.unshift(top)
        if (name === "除外") s.players.p2.field.magics.push(createInstance(EXCLUDER, s.turn, 0))
        resolveAction(s, "p2", opp, removal)
        const prompts = answerAll(s)
        const stayed = onField(s, "p1", me.instanceId)
        assert(prompts.length > 0 && s.players.p1.hand.includes(top), `${name}/${getCard(top).name}: 聞かれてめくったカードが手札に入る (${prompts.join(" | ")})`)
        if (top === MUSIC) assert(stayed?.isRested === true && stayed.waiting === undefined, `${name}: 楽族なら疲労状態で残る`)
        else assert(stayed === undefined && dest(s).includes(FLOWER), `${name}: 違えば元の行き先へ動く`)
        assert(s.players.p1.deck.length === (name === "デッキ戻し" && top === VANILLA ? 41 : 40), `${name}: デッキは1枚だけ減る (${s.players.p1.deck.length})`)
    }
}
{
    const s = game("2309-no")
    const me = put(s, "p1", FLOWER, 2)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.deck.unshift(MUSIC)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    answer(s, "no")
    answerAll(s)
    assert(!onField(s, "p1", me.instanceId) && s.players.p1.deck[0] === MUSIC && s.players.p1.hand.length === 0, "断ればめくらず破壊される")
}
{
    const cases: [string, number, PlayerId, number | null][] = [["Lv1", 1, "p2", null], ["自分の効果", 2, "p1", null], ["デッキ0枚", 2, "p2", 0]]
    for (const [name, cores, actor, deck] of cases) {
        const s = game(`2309-${name}`)
        const me = put(s, "p1", FLOWER, cores)
        const opp = actor === "p2" ? put(s, "p2", VANILLA, 1) : null
        if (deck === 0) s.players.p1.deck = []
        resolveAction(s, actor, opp, { type: "destroy", count: 1, ...(actor === "p1" ? { side: "own" as const } : {}) })
        assert(!s.pendingChoice && !onField(s, "p1", me.instanceId), `${name}: 聞かずに破壊される`)
    }
    const s = game("2309-vanish")
    const me = put(s, "p1", FLOWER, 2)
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "removeCores", from: ["spirit"], side: "opponent", target: "one", count: 2, to: "reserve" })
    answerAll(s)
    assert(!onField(s, "p1", me.instanceId) && s.players.p1.deck.length === 40, "消滅ではめくらない（Q7963）")
}

{
    // 手札に加えられないときも、残れるかはめくったカードの系統だけで決まる（カードは破棄される。Q3589・Q4506）
    const NO_GAIN = "BS18-048"
    const s = game("2309-nogain")
    const me = put(s, "p1", FLOWER, 2)
    const opp = put(s, "p2", NO_GAIN, 1)
    s.players.p1.deck.unshift(MUSIC)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    answerAll(s)
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes(MUSIC), "手札には加わらず破棄される")
    assert(onField(s, "p1", me.instanceId)?.isRested === true, "手札に加えられなくても、楽族なら残る")
}

console.log("=== 060-1: 召喚時にフィールドのマジックを戻す ===")
for (const take of ["yes", "no"] as const) {
    const s = game(`2309-060-1-${take}`)
    s.players.p1.field.magics.push(createInstance(MAGIC, s.turn, 0))
    s.players.p1.hand = [FLOWER]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null && s.pendingChoice !== null, `召喚時に聞かれる (${err})`)
    answer(s, take)
    answerAll(s)
    if (take === "yes") assert(s.players.p1.hand.includes(MAGIC) && s.players.p1.field.magics.length === 0, "マジックが手札に戻る")
    else assert(s.players.p1.field.magics.length === 1 && !s.players.p1.hand.includes(MAGIC), "断れば残る")
}

console.log("すべてのチェックに合格しました 🎉（part2309）")
